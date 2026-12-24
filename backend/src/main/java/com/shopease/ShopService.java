package com.shopease;
import java.util.*;
import java.math.BigDecimal;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import static org.springframework.http.HttpStatus.*;

@Service @Transactional
class ShopService {
    final JdbcTemplate db;
    final BCryptPasswordEncoder hash;
    final ProductRepository products;
    final Gateway gateway;
    ShopService(JdbcTemplate db,BCryptPasswordEncoder hash,ProductRepository products,Gateway gateway){
        this.db=db;this.hash=hash;this.products=products;this.gateway=gateway;
    }

    List<Map<String,Object>> rows(String sql,Object... args){return db.queryForList(sql,args);}
    Map<String,Object> one(String sql,Object... args){
        return rows(sql,args).stream().findFirst().orElseThrow(()->new ResponseStatusException(NOT_FOUND,"Record unavailable"));
    }
    JdbcTemplate jdbc(){return db;}
    Gateway payments(){return gateway;}
    BCryptPasswordEncoder encoder(){return hash;}
    ProductRepository catalogRepo(){return products;}
    long last(){return db.queryForObject("select last_insert_id()",Long.class);}
    static void check(boolean ok,String error){if(!ok)throw new ResponseStatusException(BAD_REQUEST,error);}
    static String valid(String x,int max){
        check(x!=null&&!x.isBlank()&&x.length()<=max,"Missing or oversized field");return x.trim();
    }
    String encode(String pass){
        check(pass!=null&&!pass.isBlank()&&pass.length()>=10&&pass.getBytes(java.nio.charset.StandardCharsets.UTF_8).length<=72,"Use at least 10 characters and up to 72 UTF-8 bytes");
        return hash.encode(pass);
    }
    void create(String name,String email,String password,String role){
        check(valid(email,180).matches("[A-Za-z0-9._%+!'-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,63}"),"Invalid email");
        db.update("insert into users(name,email,password,role) values(?,?,?,?)",valid(name,80),email.trim(),encode(password),role);
        db.update("insert into carts values(?)",last());
    }
    Map<String,Object> catalog(boolean all){
        return Map.of("products",products.findAll().stream().filter(p->all||p.active).map(Product::view).toList(),
            "categories",rows("select * from categories order by name"),"key",gateway.publicKey(),
            "popular",rows("select product_id,sum(qty) sold from order_items join orders on orders.id=order_id where status not in ('CANCELLED','PENDING') group by product_id order by sold desc"));
    }
    List<?> orders(Long user){
        var result=rows("select o.*,p.method,p.state,p.gateway,p.receipt,p.channel,p.payment_at,u.name,u.email from orders o join payments p on p.order_id=o.id join users u on u.id=o.user_id where (? is null or user_id=?) order by o.id desc",user,user);
        if(!result.isEmpty()){
            var lines=rows("select i.* from order_items i join orders o on o.id=i.order_id where (? is null or o.user_id=?) order by i.order_id,i.product_id",user,user);
            var grouped=lines.stream().collect(java.util.stream.Collectors.groupingBy(line->line.get("order_id")));
            result.forEach(o->o.put("items",grouped.getOrDefault(o.get("id"),List.of())));
        }
        return result;
    }
    Map<String,Object> account(long id){
        return Map.of("addresses",rows("select * from addresses where user_id=?",id),
            "cart",rows("select i.*,p.name,p.price,p.stock,p.active,p.price*i.qty subtotal from cart_items i join products p on p.id=i.product_id where user_id=?",id),
            "summary",one("""
                select coalesce(sum(p.mrp*i.qty),0) listPrice,
                       coalesce(sum((p.mrp-p.price)*i.qty),0) discount,
                       coalesce(sum(p.price*i.qty),0) total
                from cart_items i join products p on p.id=i.product_id where user_id=?
                """,id),
            "wishlist",rows("select * from wishlist_items where user_id=?",id),"orders",orders(id));
    }
    void cart(long user,long product,int qty,boolean move){
        one("select * from carts where user_id=? for update",user);
        if(qty==0){db.update("delete from cart_items where user_id=? and product_id=?",user,product);return;}
        var p=one("select stock from products where id=? and active=true",product);
        if(move)qty=1+db.queryForObject("select coalesce(max(qty),0) from cart_items where user_id=? and product_id=?",Integer.class,user,product);
        check(qty>0&&qty<=99&&qty<=(int)p.get("stock"),"Quantity unavailable");
        db.update("insert into cart_items values(?,?,?) on duplicate key update qty=?",user,product,qty,qty);
        if(move)db.update("delete from wishlist_items where user_id=? and product_id=?",user,product);
    }
    long checkout(long user,long address,boolean online){
        return checkout(user,address,online,null);
    }
    long checkout(long user,long address,boolean online,String request){
        one("select * from carts where user_id=? for update",user);
        if(request!=null){
            check(request.matches("[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}"),"Invalid checkout reference");
            // The cart row serializes requests by this customer. Avoid locking a missing key.
            var prior=rows("select order_id from payments join orders on orders.id=order_id where checkout_key=? and user_id=?",request,user);
            if(!prior.isEmpty())return (long)prior.get(0).get("order_id");
        }
        Object dest=one("select address from addresses where id=? and user_id=?",address,user).get("address");
        var items=rows("select product_id as id,qty from cart_items where user_id=? order by product_id",user);
        check(!items.isEmpty(),"Cart empty");
        BigDecimal total=BigDecimal.ZERO;
        for(var p:items){
            int qty=(int)p.get("qty");
            // Lock only purchased rows, always in ascending primary-key order.
            p.putAll(one("select name,price from products where id=? for update",p.get("id")));
            check(db.update("update products set stock=stock-? where id=? and active=true and stock>=?",qty,p.get("id"),qty)==1,"Stock changed");
            total=total.add(((BigDecimal)p.get("price")).multiply(BigDecimal.valueOf(qty)));
        }
        db.update("insert into orders(user_id,address,total,status) values(?,?,?,?)",user,dest,total,online?"PENDING":"CONFIRMED");
        long id=last();
        for(var p:items)db.update("insert into order_items values(?,?,?,?,?)",id,p.get("id"),p.get("name"),p.get("price"),p.get("qty"));
        db.update("insert into payments(order_id,method,state,gateway,checkout_key) values(?,?,?,?,?)",id,online?"RAZORPAY":"COD",online?"PENDING":"DUE",online?gateway.start(id,total):null,request);
        db.update("delete from cart_items where user_id=?",user);
        return id;
    }
    enum Stage {PENDING,CONFIRMED,PROCESSING,SHIPPED,DELIVERED,CANCELLED}
    void transition(long id,Long user,Stage next){
        var row=one("select o.*,p.state,p.method,p.gateway from orders o join payments p on o.id=p.order_id where o.id=? and (? is null or user_id=?) for update",id,user,user);
        Stage current=Stage.valueOf(row.get("status").toString());
        if(next==Stage.CANCELLED){
            check(current.ordinal()<=1&&!"PAID".equals(row.get("state")),"Cannot cancel this order");
            if(row.get("gateway")!=null){
                var attempt=gateway.latest((String)row.get("gateway"),(BigDecimal)row.get("total"));
                check(attempt==null||attempt.state().equals("FAILED"),"Check payment status before cancelling");
            }
            db.update("update products p join order_items i on i.product_id=p.id set p.stock=p.stock+i.qty where i.order_id=?",id);
            db.update("update payments set state='CANCELLED' where order_id=?",id);
        }else{
            check(user==null&&current!=Stage.PENDING&&current.ordinal()+1==next.ordinal(),"Invalid transition");
            if(next==Stage.DELIVERED)db.update("update payments set state='PAID',payment_at=current_timestamp where order_id=? and method='COD'",id);
        }
        db.update("update orders set status=? where id=?",next.name(),id);
    }
    void reconcile(String ref,String payment,Long user,String signature){
        var r=one("select * from payments p join orders o on p.order_id=o.id where gateway=? and (? is null or user_id=?) for update",ref,user,user);
        if(user!=null)gateway.verify(ref+"|"+payment,signature,false);
        if("PAID".equals(r.get("state"))){
            if(user!=null)check(payment.equals(r.get("receipt")),"Already paid");
            return;
        }
        apply(r,gateway.status(ref,payment,(BigDecimal)r.get("total")));
    }
    void sync(long order,Long user,boolean dismissed){
        var r=one("select p.*,o.status,o.total from payments p join orders o on p.order_id=o.id where order_id=? and gateway is not null and (? is null or user_id=?) for update",order,user,user);
        if("PAID".equals(r.get("state")))return;
        var latest=gateway.latest((String)r.get("gateway"),(BigDecimal)r.get("total"));
        if(latest!=null)apply(r,latest);
        else if(dismissed && "PENDING".equals(r.get("status")) && r.get("receipt")==null)
            db.update("update payments set state='DISMISSED' where order_id=?",order);
    }
    private void apply(Map<String,Object> row,Gateway.Attempt attempt){
        String state=attempt.state();
        if("CANCELLED".equals(row.get("status"))){
            if(!state.equals("PAID"))return;
            state="REFUND_REQUIRED";
        }
        if(!attempt.state().equals("PAID") && row.get("payment_at") instanceof java.sql.Timestamp old
              && old.after(attempt.created()))return;
        db.update("update payments set state=?,receipt=?,channel=?,payment_at=? where order_id=?",
            state,attempt.id(),attempt.method(),attempt.created(),row.get("order_id"));
        if(state.equals("PAID"))db.update("update orders set status='CONFIRMED' where id=? and status='PENDING'",row.get("order_id"));
    }
    void save(ProductView v){
        check(v.price()!=null&&v.mrp()!=null&&v.price().signum()>0&&v.mrp().compareTo(v.price())>=0&&v.stock()>=0&&v.price().scale()<=2&&v.mrp().scale()<=2,"Check prices and stock");
        check(v.images()!=null&&!v.images().isEmpty()&&v.images().size()<=8,"Provide 1-8 images");
        for(String url:v.images()){
            valid(url,500);
            if(url.matches("img/([1-9]|[12][0-9]|30)b?[.]svg"))continue;
            try{
                var uri=new java.net.URI(url);
                check("https".equals(uri.getScheme())&&uri.getHost()!=null&&uri.getUserInfo()==null,"Use a demo image or HTTPS URL");
            }catch(java.net.URISyntaxException ex){check(false,"Invalid image URL");}
        }
        check(v.mrp().precision()-v.mrp().scale()<=10,"Price exceeds database limit");
        one("select id from categories where id=?",v.categoryId());
        Product p=v.id()==null?new Product():products.findById(v.id()).orElseThrow();
        p.name=valid(v.name(),120);p.description=valid(v.description(),1500);
        p.price=v.price();p.mrp=v.mrp();p.categoryId=v.categoryId();p.stock=v.stock();p.active=v.active();
        p.images=new ArrayList<>(v.images());
        products.save(p);
    }
}

