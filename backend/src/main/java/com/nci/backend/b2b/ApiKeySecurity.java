package com.nci.backend.b2b;
import java.util.List;
import org.springframework.context.annotation.*;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.*;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.server.ResponseStatusException;
import com.nci.backend.auth.SecurityErrors;
@Configuration
public class ApiKeySecurity {
 @Bean @Order(2) SecurityFilterChain business(HttpSecurity http,ApiClientService clients,SecurityErrors errors) throws Exception {
  var filter=new OncePerRequestFilter(){
   @Override protected void doFilterInternal(jakarta.servlet.http.HttpServletRequest req,jakarta.servlet.http.HttpServletResponse res,jakarta.servlet.FilterChain chain)throws java.io.IOException,jakarta.servlet.ServletException {
    String header=req.getHeader("Authorization");String key=header!=null&&header.startsWith("Bearer ")?header.substring(7):null;
    String uri=req.getRequestURI().substring(req.getContextPath().length());
    boolean sandbox=uri.equals("/api/v1/sandbox")||uri.startsWith("/api/v1/sandbox/");
    var environment=sandbox?ApiClientService.Environment.SANDBOX:ApiClientService.Environment.LIVE;
    String prefix=sandbox?"/api/v1/sandbox":"/api/v1/b2b";
    String endpoint=switch(uri.substring(prefix.length())){case "/hazards/nearby"->"nearby";case "/risk/location"->"location";case "/risk/route"->"route";default->"unknown";};
    ApiClientService.Admission admission;
    try{admission=clients.admit(key,endpoint,environment);}catch(ResponseStatusException failure){int status=failure.getStatusCode().value();if(status==429)res.setHeader("Retry-After",Long.toString(((ApiClientService.QuotaExceeded)failure).retrySeconds));errors.write(req,res,status,status==429?"API quota reached. Check account usage and retry after the quota window resets.":status==403?"This operation is not enabled for these credentials.":status==503?"API entitlements are temporarily unavailable.":"Valid API credentials required.");return;}catch(org.springframework.dao.DataAccessException unavailable){errors.write(req,res,503,"API authorization is temporarily unavailable.");return;}
    SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(admission.clientId(),null,List.of(new SimpleGrantedAuthority("ROLE_API_CLIENT"))));
    res.setHeader("Cache-Control","no-store");res.setHeader("X-Request-ID",admission.requestId().toString());
    res.setHeader("X-Custerra-Environment",environment.name());
    long started=System.nanoTime();int status=500;
    try{chain.doFilter(req,res);status=res.getStatus();}
    finally{try{clients.finish(admission,status,(System.nanoTime()-started)/1000000);}catch(org.springframework.dao.DataAccessException unavailable){org.slf4j.LoggerFactory.getLogger(ApiKeySecurity.class).error("API usage completion unavailable; reservation remains recorded.");}}
   }
  };
  return http.securityMatcher("/api/v1/b2b/**","/api/v1/sandbox/**").csrf(c->c.disable()).requestCache(c->c.disable()).sessionManagement(s->s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
   .authorizeHttpRequests(r->r.anyRequest().hasRole("API_CLIENT"))
   .exceptionHandling(e->e.authenticationEntryPoint((req,res,x)->errors.write(req,res,401,"API credentials required.")))
   .addFilterBefore(filter,UsernamePasswordAuthenticationFilter.class).build();
 }
}
