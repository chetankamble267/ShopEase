package com.shopease;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@SpringBootTest @Transactional
class PaymentTests {
    @Autowired ShopService shop;
    @MockitoBean Gateway gateway;

    @Test void paymentLifecycle(){
        String email=UUID.randomUUID()+"@example.invalid";
        shop.create("Buyer",email,UUID.randomUUID().toString(),"CUSTOMER");
        long user=(long)shop.one("select id from users where email=?",email).get("id");
        shop.jdbc().update("insert into addresses(user_id,address) values(?,?)",user,"Payment test");
        long address=shop.last();
        var item=shop.one("select id,price,stock from products where stock>1 and active=true limit 1");
        long product=(long)item.get("id");
        BigDecimal price=(BigDecimal)item.get("price");
        shop.cart(user,product,1,false);
        String ref="order_"+UUID.randomUUID().toString().replace("-","");
        String key=UUID.randomUUID().toString();
        when(gateway.start(anyLong(),eq(price))).thenReturn(ref);
        long order=shop.checkout(user,address,true,key);
        assertEquals(order,shop.checkout(user,address,true,key));
        verify(gateway,times(1)).start(order,price);
        shop.sync(order,user,true);
        assertEquals("DISMISSED",state(order));
        Timestamp now=new Timestamp(System.currentTimeMillis());
        when(gateway.status(ref,"pay_failed",price)).thenReturn(new Gateway.Attempt("pay_failed","FAILED","upi",now));
        shop.reconcile(ref,"pay_failed",null,null);
        assertEquals("FAILED",state(order));
        when(gateway.status(ref,"pay_success",price)).thenReturn(new Gateway.Attempt("pay_success","PAID","card",now));
        shop.reconcile(ref,"pay_success",user,"test");
        shop.reconcile(ref,"pay_success",user,"test");
        shop.reconcile(ref,"pay_failed",null,null);
        verify(gateway,times(1)).status(ref,"pay_success",price);
        assertEquals("PAID",state(order));
        assertEquals("CONFIRMED",shop.one("select status from orders where id=?",order).get("status"));
        assertEquals((int)item.get("stock")-1,shop.one("select stock from products where id=?",product).get("stock"));
        assertThrows(ResponseStatusException.class,()->shop.transition(order,user,ShopService.Stage.CANCELLED));
    }
    Object state(long id){return shop.one("select state from payments where order_id=?",id).get("state");}

    @Test void invalidSignaturesAreRejected(){
        Gateway real=new Gateway();
        for(boolean hook:new boolean[]{true,false}){
            var failure=assertThrows(ResponseStatusException.class,()->real.verify("untrusted","00".repeat(32),hook));
            assertEquals(403,failure.getStatusCode().value());
        }
    }
    @Test void lateCaptureDoesNotReopenCancelledOrder(){
        String email=UUID.randomUUID()+"@example.invalid";
        shop.create("Test",email,UUID.randomUUID().toString(),"CUSTOMER");
        long user=(long)shop.one("select id from users where email=?",email).get("id");
        shop.jdbc().update("insert into addresses(user_id,address) values(?,?)",user,"Test");
        long address=shop.last();
        var item=shop.one("select id,price,stock from products where stock>0 and active=true limit 1");
        long pid=(long)item.get("id");
        BigDecimal price=(BigDecimal)item.get("price");
        String ref="order_"+UUID.randomUUID().toString().replace("-","");
        when(gateway.start(anyLong(),eq(price))).thenReturn(ref);
        shop.cart(user,pid,1,false);
        long order=shop.checkout(user,address,true);
        shop.transition(order,user,ShopService.Stage.CANCELLED);
        var attempt=new Gateway.Attempt("pay_late","PAID","upi",new Timestamp(System.currentTimeMillis()));
        when(gateway.status(ref,"pay_late",price)).thenReturn(attempt);
        shop.reconcile(ref,"pay_late",null,null);
        shop.reconcile(ref,"pay_late",null,null);
        assertEquals("REFUND_REQUIRED",state(order));
        assertEquals("CANCELLED",shop.one("select status from orders where id=?",order).get("status"));
        assertEquals(item.get("stock"),shop.one("select stock from products where id=?",pid).get("stock"));
    }
}
