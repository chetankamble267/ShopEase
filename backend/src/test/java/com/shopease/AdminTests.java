package com.shopease;

import java.util.UUID;
import jakarta.servlet.Filter;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.ObjectMapper;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest @Transactional
class AdminTests {
    @Autowired WebApplicationContext context;
    @Autowired @Qualifier("springSecurityFilterChain") Filter security;
    @Autowired ShopService shop;

    @Test void adminLoginAndCategory() throws Exception {
        var mvc=MockMvcBuilders.webAppContextSetup(context).addFilters(security).build();
        var session=new MockHttpSession();
        String email=UUID.randomUUID()+"@example.invalid", password=UUID.randomUUID().toString();
        shop.create("QA",email,password,"ADMIN");
        var mapper=new ObjectMapper();
        var token=mapper.readTree(mvc.perform(get("/api/session").session(session)).andReturn().getResponse().getContentAsString()).get("token").asString();
        mvc.perform(post("/api/login").session(session).header("X-CSRF-TOKEN",token)
            .param("username",email).param("password",password)).andExpect(status().isNoContent());
        mvc.perform(get("/api/admin").session(session)).andExpect(status().isOk());
        mvc.perform(get("/api/session").session(session))
            .andExpect(jsonPath("$.user.role").value("ADMIN"));
        token=mapper.readTree(mvc.perform(get("/api/session").session(session)).andReturn().getResponse().getContentAsString()).get("token").asString();
        mvc.perform(post("/api/admin/categories").session(session).contentType("application/json")
            .content("{\"name\":\""+UUID.randomUUID()+"\"}").header("X-CSRF-TOKEN",token)).andExpect(status().isOk());
        mvc.perform(post("/api/logout").session(session).header("X-CSRF-TOKEN",token))
            .andExpect(status().isNoContent());
        org.junit.jupiter.api.Assertions.assertTrue(session.isInvalid());
        mvc.perform(get("/api/admin")).andExpect(status().isUnauthorized());
    }

    @Test void customerCannotUseAdminRoutesEvenWithValidCsrf() throws Exception {
        var mvc=MockMvcBuilders.webAppContextSetup(context).addFilters(security).build();
        var session=new MockHttpSession();
        String email=UUID.randomUUID()+"@example.invalid", password=UUID.randomUUID().toString();
        shop.create("QA",email,password,"CUSTOMER");
        var mapper=new ObjectMapper();
        var token=mapper.readTree(mvc.perform(get("/api/session").session(session))
            .andReturn().getResponse().getContentAsString()).get("token").asString();
        mvc.perform(post("/api/login").session(session).header("X-CSRF-TOKEN",token)
            .param("username",email).param("password",password)).andExpect(status().isNoContent());
        var result=mvc.perform(get("/api/session").session(session))
            .andExpect(jsonPath("$.user.role").value("CUSTOMER")).andReturn();
        token=mapper.readTree(result.getResponse().getContentAsString()).get("token").asString();
        mvc.perform(get("/api/admin").session(session)).andExpect(status().isForbidden());
        mvc.perform(post("/api/admin/categories").session(session).header("X-CSRF-TOKEN",token)
            .contentType("application/json").content("{\"name\":\"Forbidden\"}"))
            .andExpect(status().isForbidden());
    }
}
