package com.shopease;

import java.util.*;
import jakarta.servlet.Filter;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.*;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;

@SpringBootTest @Transactional
class DashboardTests {
    @Autowired WebApplicationContext context;
    @Autowired @Qualifier("springSecurityFilterChain") Filter security;
    @Autowired ShopService shop;
    @Autowired EntityManager em;
    MockMvc mvc;
    MockHttpSession session=new MockHttpSession();
    ObjectMapper mapper=new ObjectMapper();
    String token="", tag=UUID.randomUUID().toString();
    String base="/api/admin";

    JsonNode call(MockHttpServletRequestBuilder req,Object data,int expected)throws Exception{
        if(data!=null)req.contentType("application/json").content(mapper.writeValueAsBytes(data));
        var response=mvc.perform(req.session(session).header("X-CSRF-TOKEN",token)).andReturn().getResponse();
        assertEquals(expected,response.getStatus());
        em.flush();em.clear();
        return mapper.readTree(response.getContentAsByteArray());
    }
    JsonNode dashboard()throws Exception{return call(get(base),null,200);}
    @BeforeEach void login()throws Exception{
        mvc=MockMvcBuilders.webAppContextSetup(context).addFilters(security).build();
        String pass=UUID.randomUUID().toString(),email=tag+"@example.invalid";
        shop.create("Test",email,pass,"ADMIN");
        token=call(get("/api/session"),null,200).get("token").asString();
        call(post("/api/login").param("username",email).param("password",pass),null,204);
        token=call(get("/api/session"),null,200).get("token").asString();
    }
    @Test void catalog()throws Exception{
        var before=dashboard().get("catalog");
        var categories=base+"/categories";
        call(post(categories),Map.of("name",tag),200);
        long cat=(long)shop.one("select id from categories where name=?",tag).get("id");
        call(put(categories+"/"+cat),Map.of("name",tag+" new"),200);
        assertEquals(tag+" new",shop.one("select name from categories where id=?",cat).get("name"));
        var fields=new HashMap<String,Object>(Map.of("name",tag,"stock",8,"images",List.of("img/1.svg"),"description","Test","price",10,"mrp",12,"categoryId",cat,"active",true));
        call(post(base+"/products"),fields,200);
        long pid=(long)shop.one("select id from products where name=?",tag).get("id");
        fields.put("id",pid);fields.put("stock",3);fields.put("images",List.of("img/2.svg","img/3.svg"));fields.put("active",false);
        call(post(base+"/products"),fields,200);
        var after=dashboard().get("catalog");
        assertEquals(before.get("products").size()+1,after.get("products").size());
        assertEquals(before.get("categories").size()+1,after.get("categories").size());
        var view=shop.catalogRepo().findById(pid).orElseThrow().view();
        assertFalse(view.active());assertEquals(3,view.stock());assertEquals(2,view.images().size());
        assertFalse(call(get("/api/catalog"),null,200).get("products").toString().contains(tag));
        call(delete(base+"/products/"+pid),null,200);
        call(delete(categories+"/"+cat),null,200);
        assertEquals(before.get("products").size(),dashboard().get("catalog").get("products").size());
        assertTrue(shop.rows("select * from product_images where product_id=?",pid).isEmpty());
    }
    @Test void customerOrdersAndRevenue()throws Exception{
        var before=dashboard();
        shop.create(tag,tag+"-buyer@example.invalid",UUID.randomUUID().toString(),"CUSTOMER");
        long u=(long)shop.one("select id from users where name=?",tag).get("id");
        for(int enabled:new int[]{0,1}){
            for(int retry=0;retry<2;retry++)
                call(put(base+"/customers/"+u),Map.of("enabled",enabled==1),200);
            assertEquals(enabled,shop.jdbc().queryForObject("select enabled from users where id=?",Integer.class,u));
        }
        shop.jdbc().update("insert into addresses(user_id,address) values(?,?)",u,"Test");
        long address=shop.last();
        var p=shop.one("select id,price,stock from products where active=true and stock>=2 limit 1");
        long pid=(long)p.get("id");
        shop.cart(u,pid,1,false);
        long cancelled=shop.checkout(u,address,false);
        call(put(base+"/orders/"+cancelled),Map.of("status","CANCELLED"),200);
        assertEquals(p.get("stock"),shop.one("select stock from products where id=?",pid).get("stock"));
        shop.cart(u,pid,1,false);
        long order=shop.checkout(u,address,false);
        for(String stage:List.of("PROCESSING","SHIPPED","DELIVERED")){
            call(put(base+"/orders/"+order),Map.of("status",stage),200);
            assertEquals(stage,shop.one("select status from orders where id=?",order).get("status"));
        }
        var after=dashboard();
        assertEquals(before.get("customers").size()+1,after.get("customers").size());
        assertEquals(before.get("orders").size()+2,after.get("orders").size());
        assertEquals(2,shop.orders(u).size());
        assertEquals(order,after.get("orders").get(0).get("id").asLong());
        assertEquals("PAID",after.get("orders").get(0).get("state").asString());
        assertEquals("CANCELLED",after.get("orders").get(1).get("state").asString());
        assertEquals(0,revenue(after).subtract(revenue(before)).compareTo((java.math.BigDecimal)p.get("price")));
    }
    java.math.BigDecimal revenue(JsonNode data){
        var sum=java.math.BigDecimal.ZERO;
        for(var o:data.get("orders"))if("PAID".equals(o.get("state").asString()))sum=sum.add(o.get("total").decimalValue());
        return sum;
    }
}
