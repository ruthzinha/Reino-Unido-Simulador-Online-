# Security Specification — Governa! Reino Unido

## 1. Data Invariants
1. **Royal Family Administration**: Only verified `ruthzinha2002@gmail.com` (`email_verified == true`) or entries in `/admins/{uid}` possess `isRoyalAdmin()` privileges (Royal Assent, Peerage/Royal Title grants, Treasury overrides, Parliament dissolution, citizen suspension, world state overrides, and reading PII in `/citizens_private`).
2. **Citizen Identity & Anti-Escalation**: A player creating `/citizens/{userId}` MUST satisfy `userId == request.auth.uid`, `isRoyalty == false` (unless `isRoyalAdmin()`), `suspended == false`, and initial `balanceGBP <= 2500`. Players CANNOT modify `isRoyalty`, `royalTitle`, `suspended`, or `createdAt` on update.
3. **PII Isolation**: Real email, phone, birth date, and NI number live exclusively in `/citizens_private/{userId}`, readable only by the owner (`request.auth.uid == userId`) or `isRoyalAdmin()`.
4. **Immutable Authorship & Terminal State Locking**: Posts, bills, votes, ballots, court cases, and transactions enforce `authorId == request.auth.uid` on create and prohibit tampering with `authorId` or `createdAt`. Finished elections and ruled court cases and Royal-Assented/vetoed bills are locked against non-admin mutations.
5. **Query & Ledger Isolation**: `bank_transactions` and `christmas_claims` enforce `resource.data` ownership on `get` and `list` so users cannot scrape other players' financial ledgers.
6. **Temporal & Structural Integrity**: All `createdAt`/`updatedAt` timestamps must equal `request.time`, all document IDs match `^[a-zA-Z0-9_\-]+$`, and all strings/numbers have strict bounds.

## 2. The "Dirty Dozen" Attack Payloads
1. **Privilege Escalation on Signup**: Citizen creates `/citizens/{uid}` with `isRoyalty: true` and `royalTitle: "King"`.
2. **Self-Granting Royal Title on Update**: Citizen updates `/citizens/{uid}` modifying `royalTitle` or `suspended`.
3. **Money Printing Cheat**: Citizen updates `/citizens/{uid}` setting `balanceGBP: 999999999`.
4. **PII Scraping**: Non-admin authenticated user calls `list` or `get` on `/citizens_private/{otherUid}`.
5. **Email Spoofing Attack**: User with `email: 'ruthzinha2002@gmail.com'` and `email_verified: false` tries to grant Royal Assent or read `/citizens_private`.
6. **Shadow Field Injection**: User sends extra unknown field `isVerified: true` on `/posts/{postId}` create.
7. **ID Poisoning**: User creates `/bills/{1500_char_junk_id}` or non-alphanumeric ID.
8. **Fake Timestamp**: User sends client timestamp `createdAt: "2020-01-01"` instead of `request.time`.
9. **Royal Assent Hijack**: Non-admin citizen updates `/bills/{billId}` status directly to `royal_assent_granted`.
10. **Double / Forged Vote**: User creates `/bills/{billId}/votes/{otherUid}` impersonating another MP.
11. **Terminal Election Tampering**: Non-admin user updates `/elections/{electionId}` when `status == 'finished'`.
12. **Bank Ledger Scraping**: Non-admin user runs `list` on `/bank_transactions` without filtering to `fromId == uid` or `toId == uid`.
