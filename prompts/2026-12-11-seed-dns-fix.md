PS C:\Users\Lenovo\OneDrive\Desktop\kata Tdd\server> npm run seed 

> event-ticket-server@1.0.0 seed
> node src/scripts/seed-events.js

Seeding failed: Error: querySrv ECONNREFUSED _mongodb._tcp.cluster0.vvpyp9r.mongodb.net
    at QueryReqWrap.onresolve [as oncomplete] (node:internal/dns/promises:294:17) {
  errno: undefined,
  code: 'ECONNREFUSED',
  syscall: 'querySrv',
  hostname: '_mongodb._tcp.cluster0.vvpyp9r.mongodb.net'
}  getting this when seeding
