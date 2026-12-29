# Fallbacks and mandatory dependency groups

Use branchchoice to diagnose a resolver that abandons a valid fallback
or skips a required package after a successful match.

```text
Package: branchchoice
Version: 1
Depends: engine-a (>= 2) | engine-b, shared-data
```

The first group needs either a qualifying `engine-a` or any `engine-b`.
The second group always needs `shared-data`. Assume no virtual providers
and no further dependencies or conflicts.

| Available candidates | Expected |
| --- | --- |
| `engine-a` 1, `engine-b` 1, `shared-data` 1 | Pass through the fallback. |
| `engine-a` 1, `shared-data` 1 | Fail the first group. |
| `engine-a` 2, `engine-b` 1 | Fail the second group. |
| `engine-a` 2, `shared-data` 1 | Pass through the first branch. |

Trace the candidate verdicts inside each group, then combine the group
verdicts. This makes a misplaced early return visible. Reversing the
alternatives preserves satisfiability here but may change preference.
These cases cover binary `Depends`. Source autobuilders have special
rules for alternatives. [Debian Policy §7.1](https://www.debian.org/doc/debian-policy/ch-relationships.html#syntax-of-relationship-fields)
