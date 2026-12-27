# Backing up SipTracker

The free Supabase plan keeps no restorable backups, so take one yourself about once a month
(and before any big database change). It takes two minutes.

## Take a backup

In the Supabase dashboard, open **SQL Editor** and run each query below. After each one, use
**Export → Download CSV** on the results and save the file somewhere private (iCloud Drive, Google
Drive), named with the date, e.g. `siptracker-drinks-2027-01-31.csv`.

**Never put backups in this repository.** They contain everyone's drinks and notes. (`*.csv` and
`backups/` are git-ignored as a safety net.)

1. Drinks — every row, including deleted ones, in the table's own column order:

   ```sql
   select * from public.drinks order by user_id, client_id;
   ```

2. Profiles:

   ```sql
   select * from public.profiles order by display_name;
   ```

Quick check that the file is complete: the row count shown under the drinks results should match

```sql
select count(*) from public.drinks;
```

## Restore

Only needed if data is actually lost. Restore profiles first, then drinks.

1. **Table Editor → profiles → Insert → Import data from CSV**, choose the profiles file.
2. **Table Editor → drinks → Insert → Import data from CSV**, choose the drinks file.

Rows that still exist will conflict on their primary key and be skipped or rejected; that's
expected. If only some rows were lost, it's safer to ask for help to merge just the missing ones
than to wipe the table and re-import.

Accounts themselves (email + password) live in Supabase Auth and aren't in these files. If an
account were deleted, the person signs up again and their profile/drinks rows need their new
user id; that's a manual fix.
