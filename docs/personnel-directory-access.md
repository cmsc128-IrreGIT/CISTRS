# PER-03: Personnel Directory access

The Directory is intentionally available to all authenticated employees. It exposes only basic work details of active staff. Private employee records and management are distinct from the Directory.

| Account permissions | Basic Directory | Private staff details and management | Availability tab |
| --- | --- | --- | --- |
| Personnel + User Accounts | Yes | Yes | If Availability is granted |
| Personnel only | Yes | No | If Availability is granted |
| Availability without administrative permission | Yes | No | Own record only |
| Other authenticated staff | Yes | No | No |
| Unauthenticated | No | No | No |

- The sidebar always opens the shared Directory. Non-admins have no Action column, View details link, Add personnel button, or private Personnel routes. Private routes are guarded before loading data.
- `GET /api/personnel/directory` requires authentication and returns basic work fields only. Private `/api/personnel` routes require Personnel and User Accounts; a Personnel-enabled employee may still read their own employee record for My Profile and personal reminders. The separate UI detail route remains administrator-only.
- Existing operational staff lookups require their module permissions and return a smaller identity-only response. The personal availability roster uses the authenticated employee ID unless the account can manage availability.
- PER-02 still controls availability reads, writes, notes visibility and dashboard synchronization independently. Directory visibility does not grant availability write access or private profile access.
- Access uses assigned features, not job titles. No role assignments, schema or seed changes.

## Verification

Run `npx tsx scripts/personnel-directory-test.ts` and `npx tsx scripts/personnel-availability-test.ts` from `backend`, then the focused Personnel and Dashboard tests. Verify the shared Directory, private direct URLs and personal Availability with multiple accounts.
