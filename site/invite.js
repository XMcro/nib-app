// An invite to a writing group (worker/groups INVITE_PAGE): the code after the # in this page's address, which the
// browser never sends, shown, and Nib opened at it (nib://group/<code>, src/lib/inbox `linkAction`).
// A stray % in it, as pasted, threw here, and the page showed no code (the audit of 2026-11-29): read as it is then.
let hash = location.hash.slice(1)
try {
  hash = decodeURIComponent(hash)
} catch {
  // Not all of it decodes: the letters and digits in it are the code all the same.
}
const raw = hash.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')
const code = /^[0-9A-HJKMNP-TV-Z]{12}$/.test(raw) ? raw.match(/.{4}/g).join('-') : null
const shown = document.getElementById('code')
const open = document.getElementById('open')
if (code) {
  shown.textContent = code
  open.href = `nib://group/${code}`
} else {
  shown.textContent = 'This link has no invite in it. Ask for the link again, or for its code.'
  shown.className = ''
  open.remove()
}
