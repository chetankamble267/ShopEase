package com.shopease;

import jakarta.servlet.Filter;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.*;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.ObjectMapper;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest @Transactional
class AccountBoundaryTests {
    @Autowired WebApplicationContext context;
    @Autowired @Qualifier("springSecurityFilterChain") Filter security;
    @Autowired ShopService shop;
    MockMvc mvc;
    final ObjectMapper json=new ObjectMapper();
    final MockHttpSession session=new MockHttpSession();
    final String password=UUID.randomUUID().toString();
    String token;
    long caller;

    long buyer(String email){
        shop.create("QA buyer",email,password,"CUSTOMER");
        return (long)shop.one("select id from users where email=?",email).get("id");
    }
    String csrf() throws Exception {
        var response=mvc.perform(get("/api/session").session(session)).andExpect(status().isOk()).andReturn().getResponse();
        return json.readTree(response.getContentAsByteArray()).get("token").asString();
    }
    @BeforeEach void login() throws Exception {
        mvc=MockMvcBuilders.webAppContextSetup(context).addFilters(security).build();
        String email=UUID.randomUUID()+"@example.invalid";
        caller=buyer(email);
        String initial=csrf(),oldId=session.getId();
        mvc.perform(post("/api/login").session(session).header("X-CSRF-TOKEN",initial)
            .with(req->{req.setRequestedSessionId(oldId);req.setRequestedSessionIdValid(true);return req;})
            .param("username",email).param("password",password)).andExpect(status().isNoContent());
        assertNotEquals(oldId,session.getId());
        token=csrf();
    }
    @Test void otherBuyerCannotReadOrMutate() throws Exception {
        long other=buyer(UUID.randomUUID()+"@example.invalid");
        shop.jdbc().update("insert into addresses(user_id,address) values(?,?)",other,"Private fixture");
        long address=shop.last();
        long product=(long)shop.one("select id from products where active and stock>0 limit 1").get("id");
        shop.cart(other,product,1,false);
        long order=shop.checkout(other,address,false);
        mvc.perform(get("/api/account").session(session).param("user_id",String.valueOf(other)))
            .andExpect(jsonPath("$.orders").isEmpty()).andExpect(jsonPath("$.addresses").isEmpty());
        mvc.perform(put("/api/addresses/"+address).session(session).header("X-CSRF-TOKEN",token)
            .contentType("application/json").content("{\"address\":\"New\"}")).andExpect(status().isNotFound());
        mvc.perform(delete("/api/addresses/"+address).session(session).header("X-CSRF-TOKEN",token))
            .andExpect(status().isNotFound());
        for(String path:List.of("/api/orders/"+order+"/cancel","/api/orders/"+order+"/payment","/api/checkout/"+address)){
            mvc.perform(post(path).session(session).header("X-CSRF-TOKEN",token)
                .contentType("application/json").content("{\"online\":false}")).andExpect(status().isNotFound());
        }
        assertEquals("CONFIRMED",shop.one("select status from orders where id=?",order).get("status"));
        assertEquals("Private fixture",shop.one("select address from addresses where id=?",address).get("address"));
    }
    @Test void csrfAndProfileOwnership() throws Exception {
        String email=UUID.randomUUID()+"@example.invalid";
        long other=buyer(email);
        var body=json.writeValueAsBytes(Map.of("name","O'Brien & Sons","role","ADMIN","id",other));
        mvc.perform(put("/api/profile").session(session).contentType("application/json").content(body))
            .andExpect(status().isForbidden());
        mvc.perform(put("/api/profile").session(session).header("X-CSRF-TOKEN",token)
            .contentType("application/json").content(body)).andExpect(status().isOk());
        assertEquals("QA buyer",shop.one("select name from users where id=?",other).get("name"));
        var me=shop.one("select name,role,password from users where id=?",caller);
        assertEquals("CUSTOMER",me.get("role"));
        assertEquals("O'Brien & Sons",me.get("name"));
        assertTrue(shop.encoder().matches(password,(String)me.get("password")));
        mvc.perform(get("/api/session").session(session)).andExpect(jsonPath("$.user.password").doesNotExist());
    }
    @Test void staleSessionRejectedEvenAfterReactivation() throws Exception {
        shop.jdbc().update("update users set auth_version=auth_version+1 where id=?",caller);
        mvc.perform(get("/api/account").session(session)).andExpect(status().isUnauthorized());
        assertTrue(session.isInvalid());
    }
    @Test void invalidInputAndCors() throws Exception {
        mvc.perform(options("/api/account").header("Origin","https://untrusted.invalid")
            .header("Access-Control-Request-Method","GET")).andExpect(status().isForbidden());
        for(String qty:List.of("-1","100","1.5")){
            mvc.perform(put("/api/cart/1").session(session).header("X-CSRF-TOKEN",token)
                .contentType("application/json").content("{\"qty\":"+qty+"}")).andExpect(status().isBadRequest());
        }
        assertTrue(shop.rows("select * from cart_items where user_id=?",caller).isEmpty());
    }
}
