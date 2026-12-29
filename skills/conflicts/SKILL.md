# When a planner misses a conflict

Use inverseedge to check whether a version match excludes the proposed
pair of packages. Request both packages explicitly.

```text
Package: inverseedge
Version: 3
Conflicts: libdemo ( = 1.0 )

Package: libdemo
Version: 1.0
```

The match rules out keeping both packages unpacked. The same pair must
still conflict with `Conflicts: libdemo (= 1.0)`. If the padded form
passes, trace the parsed target and version before changing the solver.
Switch only the target version to `1.1`. This particular conflict no
longer applies.

To separate field direction from parsing, substitute `Depends` for
`Conflicts` and restore the target version to `1.0`. The same equality
match now satisfies a requirement. Parsing errors can therefore produce
both a false missing dependency and a missed conflict.

Do not generalize the unpacking restriction to `Breaks`. That field can
permit both packages to be unpacked while preventing configuration of
the affected one. No removal strategy follows from this pairwise test.
[Debian Policy §7.4](https://www.debian.org/doc/debian-policy/ch-relationships.html#conflicting-binary-packages-conflicts)
