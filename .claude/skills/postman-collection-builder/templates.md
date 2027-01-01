# Script templates

Copy and adapt. Replace `API-004` with the case ID. In the collection JSON, each
script is an `event` with `script.type: "text/javascript"` and `exec` as an array
of lines.

## Request item

```json
{
  "name": "API-004: create request starting in 5 h 30 min",
  "event": [
    { "listen": "prerequest", "script": { "type": "text/javascript", "exec": ["…"] } },
    { "listen": "test", "script": { "type": "text/javascript", "exec": ["…"] } }
  ],
  "request": {
    "method": "POST",
    "header": [{ "key": "Content-Type", "value": "application/json" }],
    "body": { "mode": "raw", "raw": "{ … }", "options": { "raw": { "language": "json" } } },
    "url": "{{baseUrl}}/api/v1/flight-requests"
  }
}
```

Leave out `body` and `Content-Type` when the request has no body.

## Setup: register operator

Body: `email` `{{operatorEmail}}`, `password` `{{operatorPassword}}`,
`legal_name`, `national_id` `OP-{{runId}}`.

Pre-request:

```js setup-pre
const runId = Date.now() + '-' + Math.floor(Math.random() * 1e6);
pm.collectionVariables.set('runId', runId);
pm.collectionVariables.set('operatorEmail', 'qa-' + runId + '@example.com');
pm.collectionVariables.set('operatorId', '');
```

Tests:

```js setup-test
// Without the operator no case can run, so stop here.
if (pm.response.code !== 201) pm.execution.setNextRequest(null);

pm.test('Status is 201', () => pm.response.to.have.status(201));
pm.test('Operator is created at level L1', () => {
    const body = pm.response.json();
    pm.expect(body.id).to.be.a('string').and.not.empty;
    pm.expect(body.authorisation_level).to.eql('L1');
    pm.collectionVariables.set('operatorId', body.id);
});
```

## Create a flight request and capture its ID

Pre-request, window relative to now:

```js create-pre
pm.collectionVariables.set('API-004_flightRequestId', '');
const MINUTE = 60 * 1000;
const start = Date.now() + 330 * MINUTE;
pm.variables.set('windowStart', new Date(start).toISOString());
pm.variables.set('windowEnd', new Date(start + 60 * MINUTE).toISOString());
```

Tests:

```js create-test
pm.test('Status is 201', () => pm.response.to.have.status(201));
pm.test('Flight request is created in DRAFT', () => {
    const body = pm.response.json();
    pm.expect(body.id).to.be.a('string').and.not.empty;
    pm.expect(body.state).to.eql('DRAFT');
    pm.collectionVariables.set('API-004_flightRequestId', body.id);
});
```

## Kyiv local time → UTC

For curfew cases. Follows daylight saving time. `daysAhead` counts Kyiv calendar
days; keep the window between 6 hours and 60 days ahead unless the case tests that.

```js kyiv-pre
const kyivToUtc = (daysAhead, hhmm) => {
    const kyiv = (ms) => {
        const p = {};
        new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Europe/Kiev', hourCycle: 'h23', year: 'numeric', month: '2-digit',
            day: '2-digit', hour: '2-digit', minute: '2-digit'
        }).formatToParts(new Date(ms)).forEach((x) => { p[x.type] = Number(x.value); });
        return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    };
    const [h, m] = hhmm.split(':').map(Number);
    const today = new Date(kyiv(Date.now()));
    const wall = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + daysAhead, h, m);
    let utc = wall - (kyiv(wall) - wall);
    utc = wall - (kyiv(utc) - utc);
    return new Date(utc).toISOString();
};
pm.variables.set('windowStart', kyivToUtc(3, '21:00'));
pm.variables.set('windowEnd', kyivToUtc(3, '22:00'));
```

## 422 gate failure

```js gate-test
pm.test('Status is 422', () => pm.response.to.have.status(422));
pm.test('failing_gate is TIME_WINDOW', () => {
    pm.expect(pm.response.json().failing_gate).to.eql('TIME_WINDOW');
});
pm.test('rule_reference is TSD-4 §2.1', () => {
    pm.expect(pm.response.json().rule_reference).to.eql('TSD-4 §2.1');
});
pm.test('message is a non-empty string', () => {
    const message = pm.response.json().message;
    pm.expect(message).to.be.a('string');
    pm.expect(message.trim()).to.not.be.empty;
});
```

## Other errors: 400, 401, 403, 404, 409

The first test is only for `400`, `401`, `403` and `404` with a captured ID.

```js error-test
pm.test('Precondition: flight request ID is set', () => {
    pm.expect(pm.collectionVariables.get('API-004_flightRequestId')).to.be.a('string').and.not.empty;
});
pm.test('Status is 403', () => pm.response.to.have.status(403));
pm.test('error is a non-empty string', () => {
    const error = pm.response.json().error;
    pm.expect(error).to.be.a('string');
    pm.expect(error.trim()).to.not.be.empty;
});
```

## State check with GET

```js state-test
pm.test('Status is 200', () => pm.response.to.have.status(200));
pm.test('State is REJECTED', () => {
    const body = pm.response.json();
    pm.expect(body.id).to.eql(pm.collectionVariables.get('API-004_flightRequestId'));
    pm.expect(body.state).to.eql('REJECTED');
});
```

## Environment

```json
{
  "name": "<collection name> - env",
  "values": [
    { "key": "baseUrl", "value": "https://skypermit.vercel.app", "type": "default", "enabled": true },
    { "key": "operatorPassword", "value": "", "type": "secret", "enabled": true,
      "description": "At least 8 characters. Fill in locally before a run; never share." },
    { "key": "reviewerId", "value": "", "type": "default", "enabled": true,
      "description": "Sent as X-Reviewer-Id." }
  ]
}
```

Leave out the variables that no request uses.
