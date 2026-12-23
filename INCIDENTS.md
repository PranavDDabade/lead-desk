# incidents

## Problem 4 : Sales manager can see the accounts leads

How I found it: I logged in as Ravi Menon (Sales Manager) and opened the Leads page. I noticed that he could see both Sales and Accounts leads. After checking server/lib/access.js, I found that the permission logic was not working correctly.

Cause: Managers and admins were using the same rule (1 = 1), which allowed managers to see all leads. Also, there was no team check when opening a lead directly or adding a note.

Fix: I updated access.js so admins can see all leads, while managers can only see leads from their own team. I also added the same permission checks in app.js. Unauthorized requests now return 404.

Testing: I added two tests in test/access.test.js to check that a sales manager can only see sales leads and cannot open or add notes to accounts leads.

Before the fix: Both tests were failing. The list was showing 2 leads instead of 1, and opening an accounts lead returned 200 instead of 404.
```
✖ a sales manager only sees sales leads
  2 !== 1
✖ a sales manager cannot open or add notes to an accounts lead
  200 !== 404
✔ health check responds
✔ enquiry form creates a lead and sends a thank-you email
✔ enquiry form rejects a missing email
✔ admin can list leads

tests 6, pass 4, fail 2
```


After the fix: All 6 tests are passing now, and both permission issues are fixed.

```
✔ a sales manager only sees sales leads
✔ a sales manager cannot open or add notes to an accounts lead
✔ health check responds
✔ enquiry form creates a lead and sends a thank-you email
✔ enquiry form rejects a missing email
✔ admin can list leads

tests 6, pass 6, fail 0
```