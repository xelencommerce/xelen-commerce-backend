#include <netdb.h>
#include <string.h>
// Process-local network preference for this Mac; no DNS records or TLS identity are changed.
static int neon_ipv4_lookup(const char *node, const char *service, const struct addrinfo *hints, struct addrinfo **result) {
  struct addrinfo copy;
  if (node && strstr(node, ".neon.tech") && (!hints || hints->ai_family == AF_UNSPEC)) {
    memset(&copy, 0, sizeof(copy));
    if (hints) copy = *hints;
    copy.ai_family = AF_INET;
    return getaddrinfo(node, service, &copy, result);
  }
  return getaddrinfo(node, service, hints, result);
}
__attribute__((used)) static struct { const void *replacement; const void *original; } interpose_getaddrinfo
__attribute__((section("__DATA,__interpose"))) = { (const void *)neon_ipv4_lookup, (const void *)getaddrinfo };
