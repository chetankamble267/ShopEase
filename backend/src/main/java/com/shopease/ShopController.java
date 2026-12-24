package com.shopease;
import java.util.*;
import java.security.Principal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.ResponseEntity;
import org.springframework.dao.DataIntegrityViolationException;
import tools.jackson.databind.ObjectMapper;
import static com.shopease.ShopService.*;

@RestController @RequestMapping("/api") @Transactional
class ShopController {
    final ShopService s;
    ShopController(ShopService s){this.s=s;}
    record Input(String name,String email,String password,String old,String address,Integer qty,Boolean move,Boolean online,String gateway,String payment,String signature,Stage status){}
    Map<String,Object> profile(Principal p){
        return s.one("select id,name,email,role from users where email=? and enabled=true",p.getName());
    }
    long id(Principal p){return ((Number)profile(p).get("id")).longValue();}
    @GetMapping("/session") Object session(Principal p,CsrfToken token){
        return Map.of("token",token.getToken(),"user",p==null?Map.of():profile(p));
    }
    @PostMapping("/register") @ResponseStatus(org.springframework.http.HttpStatus.CREATED)
    void register(@RequestBody Input b){s.create(b.name,b.email,b.password,"CUSTOMER");}
    @GetMapping("/catalog") Object catalog(){return s.catalog(false);}
    @GetMapping("/account") Object account(Principal p){return s.account(id(p));}
    @PutMapping("/profile") void update(Principal p,@RequestBody Input b,jakarta.servlet.http.HttpServletRequest request){
        long u=id(p);
        if(b.password!=null){
            check(b.old!=null&&b.old.getBytes(java.nio.charset.StandardCharsets.UTF_8).length<=72
                &&s.encoder().matches(b.old,(String)s.one("select password from users where id=? for update",u).get("password")),"Incorrect password");
            s.jdbc().update("update users set password=?,auth_version=auth_version+1 where id=?",s.encode(b.password),u);
            request.changeSessionId();
            request.getSession().setAttribute("authVersion",s.one("select auth_version from users where id=?",u).get("auth_version"));
        }else s.jdbc().update("update users set name=? where id=?",valid(b.name,80),u);
    }
    @PostMapping("/addresses") void address(Principal p,@RequestBody Input b){
        s.jdbc().update("insert into addresses(user_id,address) values(?,?)",id(p),valid(b.address,500));
    }
    @PutMapping("/addresses/{a}") void change(Principal p,@PathVariable long a,@RequestBody Input b){
        if(s.jdbc().update("update addresses set address=? where id=? and user_id=?",valid(b.address,500),a,id(p))==0)
            throw new ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND,"Address unavailable");
    }
    @DeleteMapping("/addresses/{a}") void remove(Principal p,@PathVariable long a){
        if(s.jdbc().update("delete from addresses where id=? and user_id=?",a,id(p))==0)
            throw new ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND,"Address unavailable");
    }
    @PutMapping("/cart/{a}") void cart(Principal p,@PathVariable long a,@RequestBody Input b){check(b.qty!=null,"Quantity required"); s.cart(id(p),a,b.qty,Boolean.TRUE.equals(b.move));}
    @PutMapping("/wishlist/{a}") void wish(Principal p,@PathVariable long a){
        s.one("select id from products where active=true and id=?",a);
        s.jdbc().update("insert into wishlist_items values(?,?) on duplicate key update product_id=?",id(p),a,a);
    }
    @DeleteMapping("/wishlist/{a}") void unWish(Principal p,@PathVariable long a){
        s.jdbc().update("delete from wishlist_items where user_id=? and product_id=?",id(p),a);
    }
    @PostMapping("/cart/{a}/save") void saveForLater(Principal p,@PathVariable long a){
        wish(p,a);
        s.cart(id(p),a,0,false);
    }
    @Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    @PostMapping("/checkout/{a}") Object checkout(Principal p,@PathVariable long a,@RequestBody Input b,
            @RequestHeader(value="Idempotency-Key",required=false) String request){
        return Map.of("id",s.checkout(id(p),a,Boolean.TRUE.equals(b.online),request));
    }
    @PostMapping("/orders/{a}/payment") void sync(Principal p,@PathVariable long a,@RequestParam(defaultValue="false") boolean dismissed){
        s.sync(a,id(p),dismissed);
    }
    @PostMapping("/admin/orders/{a}/payment") void adminSync(@PathVariable long a){s.sync(a,null,false);}
    @PostMapping("/orders/{a}/cancel") void cancel(Principal p,@PathVariable long a){s.transition(a,id(p),Stage.CANCELLED);}
    @PostMapping("/verify") void verify(Principal p,@RequestBody Input b){
        s.reconcile(b.gateway,b.payment,id(p),b.signature);
    }
    @PostMapping("/webhook") void webhook(@RequestBody String body,@RequestHeader("X-Razorpay-Signature") String signature){
        s.payments().verify(body,signature,true);
        var root=new ObjectMapper().readTree(body);
        if(Set.of("payment.captured","payment.failed").contains(root.path("event").asString())){
            var pay=root.path("payload").path("payment").path("entity");
            s.reconcile(pay.path("order_id").asString(),pay.path("id").asString(),null,null);
        }
    }
    @GetMapping("/admin") Object admin(){
        return Map.of("catalog",s.catalog(true),"orders",s.orders(null),"customers",s.rows("select id,name,email,enabled from users where role='CUSTOMER'"));
    }
    record Access(Boolean enabled){}
    @PutMapping("/admin/customers/{a}") void access(@PathVariable long a,@RequestBody Access access){
        check(access.enabled()!=null,"Select account access");
        s.one("select id from users where id=? and role='CUSTOMER' for update",a);
        s.jdbc().update("update users set enabled=?,auth_version=auth_version+1 where id=? and enabled<>?",access.enabled(),a,access.enabled());
    }
    @PostMapping("/admin/products") void product(@RequestBody ProductView v){s.save(v);}
    @DeleteMapping("/admin/products/{a}") void delete(@PathVariable long a){s.catalogRepo().deleteById(a);}
    @PostMapping("/admin/categories") void add(@RequestBody Input b){s.jdbc().update("insert into categories(name) values(?)",valid(b.name,80));}
    @PutMapping("/admin/categories/{a}") void rename(@RequestBody Input b,@PathVariable long a){s.jdbc().update("update categories set name=? where id=?",valid(b.name,80),a);}
    @DeleteMapping("/admin/categories/{a}") void drop(@PathVariable long a){s.jdbc().update("delete from categories where id=?",a);}
    @PutMapping("/admin/orders/{a}") void advance(@PathVariable long a,@RequestBody Input b){
        check(b.status!=null,"Select status"); s.transition(a,null,b.status);
    }
}

@RestControllerAdvice
class Errors {
    @ExceptionHandler(org.springframework.dao.PessimisticLockingFailureException.class)
    ResponseEntity<?> busy(){
        return ResponseEntity.status(409).body(Map.of("message","Inventory is busy. Check your orders before retrying."));
    }
    @ExceptionHandler(ResponseStatusException.class) ResponseEntity<?> status(ResponseStatusException e){
        return ResponseEntity.status(e.getStatusCode()).body(Map.of("message",String.valueOf(e.getReason())));
    }
    @ExceptionHandler({DataIntegrityViolationException.class,NoSuchElementException.class})
    ResponseEntity<?> conflict(){return ResponseEntity.status(409).body(Map.of("message","Duplicate, missing or referenced record. Deactivate products with orders."));}
    @ExceptionHandler(org.springframework.web.client.RestClientException.class)
    ResponseEntity<?> gateway(){return ResponseEntity.status(502).body(Map.of("message","Payment service unavailable. Check your orders before retrying."));}
}


