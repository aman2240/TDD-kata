const dns = require('dns');
const {
  DEFAULT_DNS_SERVERS,
  resolveDnsServers,
  configureDnsServers,
} = require('../src/db/dns');

describe('dns configuration', () => {
  it('defaults to public resolvers when no override is provided', () => {
    expect(resolveDnsServers(undefined)).toEqual(DEFAULT_DNS_SERVERS);
    expect(resolveDnsServers('')).toEqual(DEFAULT_DNS_SERVERS);
    expect(resolveDnsServers('  ,  ')).toEqual(DEFAULT_DNS_SERVERS);
  });

  it('parses a trimmed, comma-separated server list', () => {
    expect(resolveDnsServers(' 1.1.1.1, 9.9.9.9 ')).toEqual(['1.1.1.1', '9.9.9.9']);
  });

  it('applies the resolved servers to the Node resolver', () => {
    const setServers = jest.spyOn(dns, 'setServers').mockImplementation(() => {});

    try {
      configureDnsServers('1.1.1.1,8.8.8.8');
      expect(setServers).toHaveBeenCalledWith(['1.1.1.1', '8.8.8.8']);
    } finally {
      setServers.mockRestore();
    }
  });
});
