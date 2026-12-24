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


## Problem 5: Notes on Every Lead Were Showing Empty

How I found it: I opened a lead that already had notes, but the note text was not visible. Only the author's name and date were showing. After checking server/app.js and the migration file 003_notes_content.sql, I found that the old note data was not being copied properly.

Cause: The migration was checking WHERE content IS NOT NULL, but the content column was newly created and empty. Because of this, the old text from the body column was never copied. The data was still present in the database, it was just not displayed.

Test: I added a test in test/notes.test.js to check whether old notes keep their text after running the migrations. It also checks that existing content is not overwritten.

Before the fix: The test was failing because the old note text was coming as null instead of 'Old note'.
```
✖ old notes keep their text after the migrations run
  null !== 'Old note'

tests 7, pass 6, fail 1
```

Fix: I added a new migration called 004_backfill_notes_content.sql. It copies the old note text from body to content wherever the content is empty. I didn't change migration 003 because it has already been applied in production. I also updated server/seed.js so that new sample notes are saved in the content column as well.

After the fix: The test is now passing, and all 7 tests are successful.

```
✔ old notes keep their text after the migrations run

tests 7, pass 7, fail 0
```

## Problem 1: Late-Night Leads Were Missing from the Summary
How I found it: I checked server/lib/digest.js, which handles the daily lead summary. I noticed that the end time had the IST timezone (+05:30), but the start time didn't. Because of this, it was using the server's local time.

Cause: AWS Lambda uses UTC by default, not IST. So the daily summary was starting at 5:30 AM instead of midnight. This caused leads received between 12 AM and 5:30 AM to be missed.

Test: I added a test in test/digest.test.js with leads from different times of the day. I also ran it in UTC to match the production environment, because the issue doesn't appear on my IST laptop.

Before the fix: Leads received at 12 AM and 2 AM were missing.
```
✖ the summary covers the whole previous day in IST
  -   '14 Jan, 12:00 AM',
  -   '14 Jan, 2:00 AM',
      '14 Jan, 11:59 PM'

tests 8, pass 7, fail 1
```

Fix: I added +05:30 to the start time so both the start and end times follow IST, regardless of the server timezone.

After the fix: All 8 tests are passing.
```
✔ the summary covers the whole previous day in IST

tests 8, pass 8, fail 0
```

## Problem 2: "Leads Today" Count Was Resetting to Zero
How I found it: I checked /api/stats in server/app.js, which provides the lead count for the Dashboard. I found that the count was stored in a variable called leadsToday instead of the database.

Cause: Production runs multiple copies of the API, and each copy had its own count in memory. Whenever a new copy started, the count was reset to 0. Also, the day was changing according to UTC instead of IST.

Test: I added two tests in test/stats.test.js. One checks that multiple API copies show the same lead count, and the other checks that the count starts fresh at midnight IST.

Before the fix: Both tests were failing.
```
✖ every copy of the API shows the same leads today count
  0 !== 1
✖ leads today counts from midnight IST
  0 !== 2

tests 10, pass 8, fail 2
```

Fix: I removed the in-memory counter and updated /api/stats to count leads directly from the database using the IST day boundary. Now every API copy returns the same count.

After the fix: All 10 tests are passing.

```
✔ every copy of the API shows the same leads today count
✔ leads today counts from midnight IST

tests 10, pass 10, fail 0
```

## Problem 3: The Leads List Was Loading Slowly
How I found it: I checked /api/leads in server/app.js. I noticed that it was loading all leads first and then running extra database queries for each lead, which was making the page slow.

Cause: This was an N+1 query problem. For every lead, the app was making separate queries to get the notes count and owner's name. With 400 sample leads, it was running around 669 queries, taking about 6.7 seconds in production.

Test: I added two tests in test/lead-list.test.js. One checks that the number of queries stays the same for 5 and 50 leads. The other checks that owner names and notes counts are displayed correctly.

Before the fix: 50 leads needed 102 queries, while 5 leads needed 12.
```
✖ the leads list uses the same number of queries for 5 or 50 leads
  102 !== 12

tests 12, pass 11, fail 1
```

Fix: I replaced the loop with a single query using LEFT JOIN to fetch leads, owner names and notes counts together. Now the API uses only 2 queries, regardless of the number of leads.

After the fix: All 12 tests are passing.
```
✔ the leads list uses the same number of queries for 5 or 50 leads
✔ the leads list shows the owner name and notes count

tests 12, pass 12, fail 0
```

## Problem 6: Duplicate Leads and Thank-You Emails
How I found it: The README mentioned that users with slow internet might click the Send button more than once. I checked web/src/EnquiryForm.jsx and found that the same submission_id was being sent every time, but the server was not checking for duplicates.

Cause: The same form could be saved multiple times, and every submission was sending another thank-you email. The email was also being sent before saving the lead.

Test: I added three tests in test/duplicates.test.js to check duplicate submissions, different forms and whether old duplicates are merged without losing their notes or owner.

Before the fix: Two tests failed, while the second safety test passed.
```
✖ sending the same form twice saves one lead and sends one email
  2 !== 1
✖ the migration merges old duplicate leads and keeps their notes and owner

tests 15, pass 13, fail 2
```

Fix: I added migration 005_unique_submission_id.sql to merge old duplicates and create a unique index. The server now saves the lead first and sends an email only for a new lead. I also disabled the Send button while the form is being submitted.

After the fix: All 15 tests are passing.
```
✔ sending the same form twice saves one lead and sends one email
✔ different forms are all saved
✔ the migration merges old duplicate leads and keeps their notes and owner

tests 15, pass 15, fail 0
```
Before deploying: Migration 005 deletes duplicate leads, so the database should be backed up first.