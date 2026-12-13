import assert from 'node:assert/strict'
import { test } from 'node:test'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { inflateRawSync } from 'node:zlib'
import { SignedXml } from 'xml-crypto'
import { createUser, migrate, resetDb, query, startApp, pool, skip } from './harness.ts'

test(
  'SAML binds a signed response to the initiating browser, exact recipient and active directory member',
  { skip },
  async (t) => {
    migrate()
    await resetDb()
    const root = mkdtempSync(tmpdir() + '/linkify-idp-')
    t.after(async () => {
      rmSync(root, { recursive: true, force: true })
      await pool.end()
    })
    const cert = execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-keyout',
        root + '/key',
        '-nodes',
        '-days',
        '1',
        '-subj',
        '/CN=idp.test',
      ],
      { stdio: ['ignore', 'pipe', 'ignore'] },
    ).toString()
    const privateKey = readFileSync(root + '/key')
    const origin = 'https://links.test',
      issuer = 'https://idp.test',
      callback = origin + '/api/saml'
    const app = await startApp({
      APP_BASE_URL: origin,
      BETTER_AUTH_URL: origin,
      SCIM_ORG_ID: 'org',
      SAML_ENTRY_POINT: issuer + '/login',
      SAML_ISSUER: issuer,
      SAML_CERT: cert,
    })
    t.after(() => app.stop())
    const uid = await createUser()
    await query("insert into organizations(id,name,integrations) values('org','Test',true)")
    await query("insert into memberships(organization_id,user_id,role) values('org',$1,'member')", [uid])
    await query("insert into scim_identities values('org','alice',$1,'Users')", [uid])
    function sign(xml: string, tag: string) {
      const sig = new SignedXml({
        privateKey,
        publicCert: cert,
        signatureAlgorithm: 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256',
        canonicalizationAlgorithm: 'http://www.w3.org/2001/10/xml-exc-c14n#',
      })
      sig.addReference({
        xpath: "//*[local-name(.)='" + tag + "']",
        transforms: [
          'http://www.w3.org/2000/09/xmldsig#enveloped-signature',
          'http://www.w3.org/2001/10/xml-exc-c14n#',
        ],
        digestAlgorithm: 'http://www.w3.org/2001/04/xmlenc#sha256',
      })
      sig.computeSignature(xml, { location: { reference: "/*/*[local-name(.)='Issuer']", action: 'after' } })
      return sig.getSignedXml()
    }
    async function login(recipient = callback) {
      const start = await fetch(app.baseUrl + '/api/saml', { redirect: 'manual' })
      assert.equal(start.status, 302)
      const cookie = start.headers.get('set-cookie')!.split(';')[0]
      const request = new URL(start.headers.get('location')!).searchParams.get('SAMLRequest')!
      const id = inflateRawSync(Buffer.from(request, 'base64'))
        .toString()
        .match(/ ID="([^"]+)"/)![1]
      const now = new Date().toISOString(),
        until = new Date(Date.now() + 120000).toISOString()
      const assertion = sign(
        `<Assertion xmlns="urn:oasis:names:tc:SAML:2.0:assertion" ID="a${id}" Version="2.0" IssueInstant="${now}"><Issuer>${issuer}</Issuer><Subject><NameID>alice</NameID><SubjectConfirmation Method="urn:oasis:names:tc:SAML:2.0:cm:bearer"><SubjectConfirmationData Recipient="${recipient}" InResponseTo="${id}" NotOnOrAfter="${until}"/></SubjectConfirmation></Subject><Conditions NotOnOrAfter="${until}"><AudienceRestriction><Audience>${origin}</Audience></AudienceRestriction></Conditions><AuthnStatement AuthnInstant="${now}"><AuthnContext><AuthnContextClassRef>urn:oasis:names:tc:SAML:2.0:ac:classes:Password</AuthnContextClassRef></AuthnContext></AuthnStatement></Assertion>`,
        'Assertion',
      )
      const response = sign(
        `<Response xmlns="urn:oasis:names:tc:SAML:2.0:protocol" Destination="${callback}" ID="r${id}" InResponseTo="${id}" Version="2.0" IssueInstant="${now}"><Issuer xmlns="urn:oasis:names:tc:SAML:2.0:assertion">${issuer}</Issuer><Status><StatusCode Value="urn:oasis:names:tc:SAML:2.0:status:Success"/></Status>${assertion}</Response>`,
        'Response',
      )
      return (browser = cookie) =>
        fetch(app.baseUrl + '/api/saml', {
          redirect: 'manual',
          method: 'POST',
          headers: { cookie: browser },
          body: new URLSearchParams({ SAMLResponse: Buffer.from(response).toString('base64') }),
        })
    }
    const post = await login()
    assert.equal((await post('')).status, 403)
    const result = await post()
    assert.equal(result.status, 303)
    const session = result.headers.get('set-cookie')!.split(';')[0]
    assert.equal((await fetch(app.baseUrl + '/api/workspace?org=org', { headers: { cookie: session } })).status, 200)
    assert.equal((await post()).status, 403)
    assert.equal((await (await login(origin + '/other'))()).status, 403)
    await query('update organizations set identity=false')
    assert.equal((await fetch(app.baseUrl+'/api/saml',{redirect:'manual'})).status,404)
    await query('update organizations set identity=true')
    await query('update memberships set suspended_at=now()')
    assert.equal((await (await login())()).status, 403)
  },
)
