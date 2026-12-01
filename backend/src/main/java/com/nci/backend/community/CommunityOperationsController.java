package com.nci.backend.community;

import com.nci.backend.auth.AccountRepository;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/internal/community/moderators")
public class CommunityOperationsController {
    record Moderator(String username) {}
    private final JdbcTemplate jdbc;
    private final AccountRepository accounts;
    private final Clock clock;

    public CommunityOperationsController(JdbcTemplate jdbc,AccountRepository accounts,Clock clock) {
        this.jdbc=jdbc;
        this.accounts=accounts;
        this.clock=clock;
    }

    @GetMapping
    ResponseEntity<List<Moderator>> list() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(jdbc.query("""
            select a.username from community_moderator m join user_account a on a.id=m.account_id order by a.username
            """,(r,n)->new Moderator(r.getString(1))));
    }

    @PutMapping("/{username}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void grant(@PathVariable String username) { change(username,true); }

    @DeleteMapping("/{username}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void revoke(@PathVariable String username) { change(username,false); }

    private void change(String username,boolean grant) {
        if (!username.matches("[a-zA-Z0-9_]{3,40}")) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        var account=accounts.find(username).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        var id=account.id();
        jdbc.queryForObject("select id from user_account where id=? for no key update",UUID.class,id);
        var changed=grant ? jdbc.update("insert into community_moderator values (?) on conflict do nothing",id)
                : jdbc.update("delete from community_moderator where account_id=?",id);
        if (changed==1) jdbc.update("insert into community_moderator_change values (?,?,?,?)",
                UUID.randomUUID(),id,Timestamp.from(clock.instant()),grant ? "GRANTED" : "REVOKED");
    }
}
