// SPDX-License-Identifier: Apache-2.0
// Native Debian relation parsing and version evaluation over synthetic facts.
// The fixture is the complete candidate set for each individual expression.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const data = JSON.parse(readFileSync(new URL('./cases.json', import.meta.url), 'utf8'));
const env = { PATH: '/usr/bin:/bin', LC_ALL: 'C' };
const options = { encoding: 'utf8', env, timeout: 10000 };

// Feed data over stdin so no package or relationship is ever executable code.
// Dpkg::Deps::KnownFacts contains only the current synthetic fixture.
const evaluator = String.raw`
use strict;
use warnings;
use JSON::PP;
use Dpkg::Deps qw(deps_parse);
use Dpkg::Deps::KnownFacts;
my $input = decode_json(do { local $/; <STDIN> });
my $arch = $input->{architecture};
my %opts = (host_arch => $arch, build_arch => $arch);
my @answers;
for my $row (@{$input->{cases}}) {
    my ($id, $fixture, $field, $expr) = @$row;
    my $records = $input->{fixtures}{$fixture} // die "Unknown fixture for $id";
    my $facts = Dpkg::Deps::KnownFacts->new();
    for my $pkg (@$records) {
        $facts->add_installed_package(
            $pkg->{name}, $pkg->{version}, $arch, $pkg->{multiArch} // 'no'
        );
        next unless defined $pkg->{provides};
        my $offers = deps_parse($pkg->{provides}, %opts, union => 1, virtual => 1)
            // die "Invalid Provides for $id";
        for my $offer ($offers->get_deps()) {
            $facts->add_provided_package(
                $offer->{package}, $offer->{relation}, $offer->{version}, $pkg->{name}
            );
        }
    }
    # A negative field is a union of prohibitions, not a conjunction.
    # Keep each test atomic so a single match explains the verdict.
    my $negative = $field eq 'Conflicts' || $field eq 'Breaks';
    my $dep = deps_parse($expr, %opts, union => $negative)
        // die "Invalid relation for $id";
    die "Empty relation for $id" if $dep->is_empty();
    if ($negative) {
        my @members = $dep->get_deps();
        die "Expected one prohibition for $id" unless @members == 1;
        $dep = $members[0];
    }
    my $result = $dep->get_evaluation($facts);
    push @answers, { id => $id, match => !defined($result) ? 'unknown' :
        $result ? 'yes' : 'no' };
}
print encode_json({ module => $Dpkg::Deps::VERSION, answers => \@answers });
`;

const dpkg = execFileSync('/usr/bin/dpkg', ['--version'], options).split('\n')[0];
const { module: version, answers } = JSON.parse(execFileSync(
  '/usr/bin/perl', ['-e', evaluator], { ...options, input: JSON.stringify(data) },
));
assert.ok(data.cases.length > 0);
assert.equal(answers.length, data.cases.length);
assert.equal(new Set(data.cases.map(([id]) => id)).size, data.cases.length);
console.log(`${dpkg} | Dpkg::Deps ${version} | host/build ${data.architecture}`);
console.log('id | fixture | field | expression | match | field decision');
const failures = [];
for (const [i, [id, fixture, field, expr, expected]] of data.cases.entries()) {
  const answer = answers[i];
  assert.equal(answer.id, id);
  assert.ok(['yes', 'no', 'unknown'].includes(answer.match));
  assert.ok(['Depends', 'Pre-Depends', 'Conflicts', 'Breaks'].includes(field));
  const negative = field === 'Conflicts' || field === 'Breaks';
  // "unknown" is not evidence of a match over a closed fixture. Expose it
  // verbatim so readers can distinguish absence from a specific mismatch.
  const match = answer.match === 'yes';
  const decision = negative ? (match ? 'triggered' : 'clear') : (match ? 'met' : 'unmet');
  console.log([id, fixture, field, JSON.stringify(expr), answer.match, decision].join(' | '));
  if (decision !== expected) failures.push({ id, expected, decision });
}
assert.deepEqual(failures, [], 'native verdict differs from the fixture');
console.log(`PASS ${answers.length} field decisions`);
