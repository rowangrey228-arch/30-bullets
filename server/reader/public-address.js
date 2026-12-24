import { BlockList, isIP } from 'node:net';

// Addresses that are not on the open internet: this computer itself, home and
// office networks, hosting companies' inside services, and ranges set aside for
// tests. The list follows IANA's registries of special-purpose addresses.
const notPublic = new BlockList();
for (const [start, size] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3],
  ['168.63.129.16', 32], // Looks public, but it is Microsoft's cloud talking to its own machines.
]) notPublic.addSubnet(start, size, 'ipv4');

// In IPv6 only this block is given out for public use, so everything else is
// refused. That also stops IPv4 addresses hidden inside IPv6 ones.
const publicIPv6 = new BlockList();
publicIPv6.addSubnet('2000::', 3, 'ipv6');
// Parts of that block that can hide an IPv4 address too, or are only for tests.
for (const [start, size] of [
  ['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20],
]) notPublic.addSubnet(start, size, 'ipv6');

/** True only for a numeric address on the open internet. */
export function isPublicAddress(address) {
  const version = isIP(address);
  if (version === 4) return !notPublic.check(address, 'ipv4');
  if (version === 6) return publicIPv6.check(address, 'ipv6') && !notPublic.check(address, 'ipv6');
  return false;
}
