package com.shopease;
import java.util.*;
import org.springframework.context.annotation.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.userdetails.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import jakarta.servlet.http.*;
import jakarta.servlet.*;
import org.springframework.web.cors.*;

@Configuration
class Security {
    @Bean BCryptPasswordEncoder encoder(){ return new BCryptPasswordEncoder(12); }

    @Bean UserDetailsService accounts(JdbcTemplate db){
        return email -> db.query("select * from users where email=? and enabled=true",
            (r,i)->User.withUsername(r.getString("email")).password(r.getString("password"))
                .roles(r.getString("role")).build(), email).stream().findFirst()
                .orElseThrow(()->new UsernameNotFoundException("Unknown account"));
    }

    @Bean SecurityFilterChain chain(HttpSecurity http,JdbcTemplate db,@Value("${SHOP_ORIGIN:http://localhost:5500}") String origin) throws Exception{
        var cors=new CorsConfiguration();
        cors.setAllowedOrigins(List.of(origin));
        cors.setAllowedHeaders(List.of("Content-Type","X-CSRF-TOKEN","Idempotency-Key"));
        cors.setAllowedMethods(List.of("GET","POST","PUT","DELETE","OPTIONS"));
        cors.setAllowCredentials(true);
        var checkSession = new OncePerRequestFilter(){
            @Override protected void doFilterInternal(HttpServletRequest req,HttpServletResponse res,FilterChain next)
                    throws ServletException,java.io.IOException {
                var auth=SecurityContextHolder.getContext().getAuthentication();
                var session=req.getSession(false);
                if(session!=null && auth!=null && auth.getPrincipal() instanceof UserDetails){
                    boolean current=db.query("select role,auth_version from users where email=? and enabled=true",
                        (r,i)->Objects.equals(r.getLong("auth_version"),session.getAttribute("authVersion"))
                            && auth.getAuthorities().contains(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_"+r.getString("role"))),
                        auth.getName()).contains(true);
                    if(!current){
                        session.invalidate();
                        SecurityContextHolder.clearContext();
                        res.setStatus(401);
                        return;
                    }
                }
                next.doFilter(req,res);
            }
        };
        return http.cors(c->c.configurationSource(req->cors))
            .addFilterBefore(checkSession,AuthorizationFilter.class)
            .csrf(c->c.ignoringRequestMatchers("/api/webhook"))
            .authorizeHttpRequests(a->a.requestMatchers("/api/health","/api/session","/api/register","/api/catalog","/api/webhook","/error").permitAll()
                .requestMatchers("/api/admin/**").hasRole("ADMIN").anyRequest().authenticated())
            .formLogin(f->f.loginProcessingUrl("/api/login")
                .successHandler((req,res,auth)->{
                    req.getSession().setAttribute("authVersion",db.queryForObject(
                        "select auth_version from users where email=?",Long.class,auth.getName()));
                    res.setStatus(204);
                })
                .failureHandler((req,res,e)->res.setStatus(401)).permitAll())
            .logout(l->l.logoutUrl("/api/logout").logoutSuccessHandler((req,res,a)->res.setStatus(204)))
            .exceptionHandling(e->e.authenticationEntryPoint((req,res,x)->res.setStatus(401)))
            .build();
    }

    @Bean @Profile("dev")
    CommandLineRunner seed(ShopService shop){
        return args->{
            for(String role:List.of("ADMIN","CUSTOMER")){
                String email=System.getenv("DEV_"+role+"_EMAIL"),pass=System.getenv("DEV_"+role+"_PASSWORD");
                if(email!=null && pass!=null && shop.rows("select id from users where email=?",email).isEmpty())
                    shop.create(role,email,pass,role);
            }
        };
    }
}
