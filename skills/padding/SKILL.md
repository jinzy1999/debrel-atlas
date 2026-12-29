# Exact dependencies with extra whitespace

Use spacepin when a dependency disappears after a formatting change.
The only candidate is `libdemo` version `1.0`. These are synthetic binary
package records.

```text
Package: spacepin
Version: 1.0
Depends: libdemo ( = 1.0 )

Package: libdemo
Version: 1.0
```

Both records belong in the dependency closure. Change only the constraint
to `(= 1.0)`, `( = 1.0)` or `(= 1.0 )`. Each spelling must produce the
same package name, equality operator and version. A horizontal tab in
place of either padding space should also preserve the match.

If only leading padding fails, inspect whether the parser includes the
parenthesized clause in the package name. If only trailing padding fails,
check the captured version for a final blank. As a control, `(= 1.1)`
must remain unsatisfied. A parser that silently drops the constraint
would pass every positive case.

This checks a single relationship, independent of package configuration
order. Keep the version token itself intact. [Debian Policy §7.1](https://www.debian.org/doc/debian-policy/ch-relationships.html#syntax-of-relationship-fields)
