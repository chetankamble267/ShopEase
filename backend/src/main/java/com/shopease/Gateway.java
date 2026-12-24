package com.shopease;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.security.*;
import static java.nio.charset.StandardCharsets.UTF_8;
import java.util.*;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;
import static org.springframework.http.HttpStatus.*;

@Component
class Gateway {
    final String key=System.getenv("RAZORPAY_KEY_ID"),secret=System.getenv("RAZORPAY_KEY_SECRET"),hook=System.getenv("RAZORPAY_WEBHOOK_SECRET");
    String publicKey(){return key!=null&&key.matches("rzp_test_[a-zA-Z0-9]+")&&secret!=null&&!secret.isBlank()?key:"";}
    RestClient client(){
        if(publicKey().isEmpty())throw new ResponseStatusException(SERVICE_UNAVAILABLE,"Test payments offline");
        var transport=new org.springframework.http.client.SimpleClientHttpRequestFactory();
        transport.setConnectTimeout(8000);
        transport.setReadTimeout(15000);
        return RestClient.builder().requestFactory(transport).baseUrl("https://api.razorpay.com/v1")
            .defaultHeaders(h->h.setBasicAuth(key,secret)).build();
    }
    String start(long id,BigDecimal amount){
        var order=client().post().uri("/orders").body(Map.of("amount",amount.movePointRight(2).longValueExact(),"currency","INR","receipt","shop-"+id))
            .retrieve().body(Map.class);
        if(order==null || !String.valueOf(order.get("id")).matches("order_[a-zA-Z0-9]+")
                || !"INR".equals(order.get("currency")) || !(order.get("amount") instanceof Number n)
                || n.longValue()!=amount.movePointRight(2).longValueExact())
            throw new ResponseStatusException(BAD_GATEWAY,"Invalid gateway order");
        return (String)order.get("id");
    }
    void verify(String message,String signature,boolean webhook){
        try{
            Mac mac=Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec((webhook?hook:secret).getBytes(UTF_8),"HmacSHA256"));
            if(MessageDigest.isEqual(mac.doFinal(message.getBytes(UTF_8)),HexFormat.of().parseHex(signature)))return;
        }catch(GeneralSecurityException|RuntimeException ignored){}
        throw new ResponseStatusException(FORBIDDEN,"Invalid signature");
    }
    record Attempt(String id,String state,String method,java.sql.Timestamp created){}

    Attempt status(String ref,String payment,BigDecimal amount){
        ShopService.check(payment!=null&&payment.matches("pay_[a-zA-Z0-9]+"),"Invalid payment");
        var p=client().get().uri("/payments/{id}",payment).retrieve().body(Map.class);
        ShopService.check(ref.equals(p.get("order_id"))&&"INR".equals(p.get("currency"))&&amount.movePointRight(2).longValueExact()==((Number)p.get("amount")).longValue(),"Payment mismatch");
        ShopService.check(payment.equals(p.get("id")),"Invalid payment ID");
        return read(p);
    }
    private Attempt read(Map<?,?> p){
        String state=switch(String.valueOf(p.get("status"))){
            case "captured" -> "PAID";
            case "failed" -> "FAILED";
            case "refunded" -> "REFUNDED";
            default -> "PENDING";
        };
        return new Attempt((String)p.get("id"),state,(String)p.get("method"),
            new java.sql.Timestamp(((Number)p.get("created_at")).longValue()*1000));
    }
    Attempt latest(String ref,BigDecimal amount){
        var result=client().get().uri("/orders/{ref}/payments",ref).retrieve().body(Map.class);
        if(result==null || !(result.get("items") instanceof List<?> items))
            throw new ResponseStatusException(BAD_GATEWAY,"Invalid payment history");
        Attempt latest=null;
        for(Object item:items){
            Map<?,?> p=(Map<?,?>)item;
            ShopService.check(ref.equals(p.get("order_id"))&&"INR".equals(p.get("currency"))
                && amount.movePointRight(2).longValueExact()==((Number)p.get("amount")).longValue(),"Payment mismatch");
            var a=read(p);
            if(a.state().equals("PAID"))return a;
            if(latest==null || a.created().after(latest.created()))latest=a;
        }
        return latest;
    }
}
