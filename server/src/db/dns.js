const dns = require('dns');

const DEFAULT_DNS_SERVERS = ['8.8.8.8', '8.8.4.4', '1.1.1.1'];

function resolveDnsServers(value) {
  if (typeof value !== 'string' || value.trim() === '') {
    return DEFAULT_DNS_SERVERS;
  }

  const servers = value
    .split(',')
    .map((server) => server.trim())
    .filter(Boolean);

  return servers.length > 0 ? servers : DEFAULT_DNS_SERVERS;
}

function configureDnsServers(value = process.env.DNS_SERVERS) {
  const servers = resolveDnsServers(value);

  try {
    dns.setServers(servers);
  } catch (error) {
    console.warn(
      `Unable to configure DNS servers (${servers.join(', ')}): ${error.message}`
    );
  }
}

module.exports = { DEFAULT_DNS_SERVERS, resolveDnsServers, configureDnsServers };
