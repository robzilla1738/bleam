const heading = document.querySelector('h1')
const status = document.querySelector('[role=status]')
const form = document.querySelector('form')
const password = form.querySelector('input')
const change = document.querySelector('#switch')
const back = document.querySelector('#back')
const params = new URLSearchParams(location.search)
const manage = params.has('manage')
const session = manage ? localStorage.getItem('vein.token') : ''
const linking = params.has('link')
if (linking) back.href = '/link'
const here = location.origin + '/account.html' + location.search

async function request(path, method = 'GET', data) {
  const headers = { 'Content-Type': 'application/json' }
  if (session) headers.Authorization = 'Bearer ' + session
  const response = await fetch('/api/' + path, { method, headers, body: JSON.stringify(data) })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error)
  return result
}

function load(src, key) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = src
    script.crossOrigin = 'anonymous'
    if (key) script.dataset.clerkPublishableKey = key
    script.onload = resolve
    script.onerror = () => reject(new Error('Could not reach Clerk. Check your connection or use your Vein password.'))
    document.head.append(script)
  })
}

function confirmAccount(method, label, description) {
  status.textContent = description
  form.hidden = false
  password.disabled = !manage
  password.parentElement.hidden = !manage
  const submit = form.querySelector('button')
  submit.textContent = label
  form.onsubmit = async event => {
    event.preventDefault()
    submit.disabled = change.disabled = true
    try {
      const token = method === 'DELETE' ? '' : await Clerk.session.getToken({ skipCache: true })
      const result = await request('clerk', method, { token, password: password.value })
      if (!manage) localStorage.setItem('vein.token', result.token)
      if (method === 'DELETE') {
        location.replace(back.href)
        return
      }
      // Leave only the revocable Vein device session on shared browsers.
      form.hidden = change.hidden = true
      status.textContent = 'Finishing sign-in…'
      try {
        await Clerk.signOut({ redirectUrl: back.href })
      } catch {
        status.textContent = 'Vein is ready, but Clerk is still signed in. Close this private window if you share this browser.'
      }
    } catch (error) {
      status.textContent = error.message
      password.value = ''
      submit.disabled = change.disabled = false
    }
  }
}

async function start() {
  const config = await request('clerk')
  if (location.origin !== config.origin) throw new Error('Open Vein at ' + config.origin + ' to use Clerk.')
  if (manage) {
    back.href = '/you'
    heading.textContent = 'Connect Clerk'
    const me = await request('me')
    if (me.clerk_linked) {
      heading.textContent = 'Disconnect Clerk'
      confirmAccount('DELETE', 'Disconnect and sign out other devices',
        'Keep your Vein password and library. This will sign you out on other devices.')
      return
    }
  }
  const cdn = config.issuer + '/npm/@clerk/'
  await Promise.all([load(cdn + 'ui@1/dist/ui.browser.js'), load(cdn + 'clerk-js@6/dist/clerk.browser.js', config.key)])
  await Clerk.load({ ui: { ClerkUI: window.__internal_ClerkUICtor } })
  if (!Clerk.isSignedIn) {
    status.textContent = manage ? 'Choose the account you want to connect.' : 'Use the account connected to your Vein profile.'
    Clerk.mountSignIn(document.querySelector('#signin'), {
      routing: 'hash', forceRedirectUrl: here, signUpForceRedirectUrl: here,
      appearance: { variables: { colorPrimary: '#fc6073', colorPrimaryForeground: '#10090a', fontFamily: 'Archivo, sans-serif' },
        elements: {
          headerTitle: { display: 'none' }, headerSubtitle: { display: 'none' },
          card: { padding: '22px' }, rootBox: { width: '100%' }, cardBox: { width: '100%' },
          formButtonPrimary: { minHeight: '44px' }, formFieldInput: { minHeight: '44px' },
          socialButtonsBlockButton: { minHeight: '44px' }
        }
      }
    })
    return
  }
  const name = Clerk.user.primaryEmailAddress?.emailAddress || Clerk.user.username || Clerk.user.id
  change.hidden = false
  change.onclick = () => Clerk.signOut({ redirectUrl: here })
  if (manage) confirmAccount('PUT', 'Connect account', 'Confirm your Vein password to connect ' + name + '.')
  else confirmAccount('POST', 'Continue', 'Sign in as ' + name)
}

start().catch(error => { status.textContent = error.message })
