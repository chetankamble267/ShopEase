package com.shopease;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;
import static org.junit.jupiter.api.Assertions.*;
import java.util.UUID;

@SpringBootTest @Transactional
class CheckoutTests {
    @Autowired ShopService s;
    @Test void codAndCancellation(){
        String email=UUID.randomUUID()+"@example.org";
        s.create("Buyer",email,UUID.randomUUID().toString(),"CUSTOMER");
        long u=(long)s.one("select id from users where email=?",email).get("id");
        s.jdbc().update("insert into addresses(user_id,address) values(?,?)",u,"Demo");
        long a=s.last();
        var p=s.one("select id,stock,price from products where active=true and stock>=2 limit 1");
        long id=(long)p.get("id");
        s.cart(u,id,2,false);
        long o=s.checkout(u,a,false);
        assertEquals(((java.math.BigDecimal)p.get("price")).multiply(java.math.BigDecimal.valueOf(2)),s.one("select total from orders where id=?",o).get("total"));
        assertTrue(s.rows("select * from cart_items where user_id=?",u).isEmpty());
        s.transition(o,u,ShopService.Stage.CANCELLED);
        assertEquals(p.get("stock"),s.one("select stock from products where id=?",id).get("stock"));
        assertThrows(org.springframework.web.server.ResponseStatusException.class,()->s.transition(o,u,ShopService.Stage.CANCELLED));
    }
}

