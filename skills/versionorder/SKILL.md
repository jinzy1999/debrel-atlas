# Debian version comparisons at release boundaries

Use versionrace to isolate a mistaken version sort from a missing
package. With the requirement below, evaluate one candidate at a time.

```text
Depends: versionrace (>= 2.0-1)
```

| Candidate | Satisfies | First deciding component |
| --- | --- | --- |
| `2.0~rc1-99` | No | The tilde sorts before the end of `2.0`. |
| `2.0` | No | An absent revision compares as zero. |
| `2.0-1` | Yes | Equality meets the inclusive bound. |
| `2.0-10` | Yes | The revision is numerically greater than one. |
| `1:1.0-1` | Yes | Epoch one outranks the implicit epoch zero. |

To catch lexical ordering of digit runs, raise the minimum to
`2.0-9`. The candidate `2.0-10` still passes, while `2.0-1` now fails.
To check strictness, use `(>> 2.0-1)` and ensure equality fails.

Record the first difference in epoch, upstream version or Debian revision.
This test only checks comparison. It does not select a preferred repository
or decide an upgrade policy. [Debian Policy §5.6.12](https://www.debian.org/doc/debian-policy/ch-controlfields.html#version)
