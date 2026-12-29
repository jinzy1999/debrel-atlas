# Versioned virtual packages

Use virtualoffer when the version printed beside a provider looks
new enough but a dependency on its advertised feature fails.

```text
Package: virtualoffer
Version: 9
Provides: render-api (= 2)

Package: preview
Version: 1
Depends: render-api (>= 3)
```

Assume there is no concrete package named `render-api` and no second
provider. The dependency fails. The comparison is between the advertised
version `2` and the requested minimum `3`. The provider's own version
`9` applies to dependencies on its concrete name.

Change the offer to `render-api ( = 3 )` and the dependency succeeds.
Remove the version from the offer and it fails again. That bare offer
would still satisfy an unversioned `Depends: render-api`.

Keep the operator rules separate. A versioned offer uses `=` even when
the consumer specifies a range. Treat `Provides: render-api (>= 3)`
as invalid input. This example assumes a single architecture.
[Debian Policy §7.5](https://www.debian.org/doc/debian-policy/ch-relationships.html#virtual-packages-provides)
