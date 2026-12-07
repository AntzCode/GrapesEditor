/**
 * Grapes Builder forms: submits with fetch and shows the server's answer in place (docs/07).
 *
 * The form may come from a cached page, so its CSRF token and render stamp may be stale. Before each
 * submit we fetch fresh ones from task=form.token, which also starts the visitor's session. Validation
 * is the server's; this script only displays its errors. Without JavaScript the form posts normally.
 *
 * @copyright (C) 2026 AntzCode
 * @license   GNU General Public License version 2 or later; see LICENSE
 */

const text = (key, fallback) => (window.Joomla?.Text?._(key, fallback) || fallback);

function fieldBox(form, name) {
  return form.querySelector(`.gjsbuilder-field[data-field="${CSS.escape(name)}"]`);
}

function clearErrors(form) {
  form.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
  form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
  form.querySelectorAll('.invalid-feedback').forEach((el) => {
    el.textContent = '';
    el.hidden = true;
  });
}

function showErrors(form, errors) {
  let first = null;

  Object.entries(errors).forEach(([name, message]) => {
    const box = fieldBox(form, name);
    if (!box) {
      return;
    }
    const inputs = box.querySelectorAll('input, select, textarea');
    inputs.forEach((input) => {
      input.classList.add('is-invalid');
      input.setAttribute('aria-invalid', 'true');
    });
    const feedback = box.querySelector('.invalid-feedback');
    if (feedback) {
      feedback.textContent = message;
      feedback.hidden = false;
    }
    first ??= inputs[0];
  });

  first?.focus();
}

function status(form, html, kind) {
  const box = form.querySelector('.gjsbuilder-form__status');
  box.innerHTML = '';
  const alert = document.createElement('div');
  alert.className = `alert alert-${kind}`;
  alert.innerHTML = html;
  box.append(alert);
  return box;
}

async function submit(form) {
  const stampInput = form.querySelector('input[name="stamp"]');
  const tokenUrl = new URL(form.dataset.tokenUrl, window.location.href);
  // Seconds since the page loaded: the server dates the fresh stamp back by this much (time trap).
  tokenUrl.searchParams.set('elapsed', String(Math.floor(performance.now() / 1000)));
  tokenUrl.searchParams.set('stamp', stampInput.value);
  // POST, so no page cache ever stores a token response.
  const fresh = await fetch(tokenUrl, { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json' } }).then((r) => r.json());
  stampInput.value = fresh.stamp;

  const data = new FormData(form);
  // Replace whatever (possibly cached) token the page carried with the session's current one.
  form.querySelectorAll('input[type="hidden"][value="1"]').forEach((input) => {
    if (/^[0-9a-f]{32}$/.test(input.name)) {
      data.delete(input.name);
    }
  });
  data.set(fresh.token, '1');

  const url = new URL(form.action, window.location.href);
  url.searchParams.set('format', 'json');

  const res = await fetch(url, {
    method: 'POST',
    body: data,
    credentials: 'same-origin',
    headers: { Accept: 'application/json', 'X-CSRF-Token': fresh.token },
  });
  return res.json();
}

function bind(form) {
  if (form.dataset.gjsbuilderBound) {
    return;
  }
  form.dataset.gjsbuilderBound = '1';

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (form.getAttribute('aria-busy') === 'true') {
      return;
    }
    form.setAttribute('aria-busy', 'true');
    clearErrors(form);
    status(form, text('COM_GJSBUILDER_FORM_SENDING', 'Sending…'), 'info');

    let answer;
    try {
      answer = await submit(form);
    } catch {
      answer = { ok: false, message: text('COM_GJSBUILDER_FORM_NETWORK_ERROR', 'Your message could not be sent.') };
    }
    form.removeAttribute('aria-busy');

    if (answer.ok) {
      // The message is site-configured HTML; replace the form with it.
      const box = status(form, answer.message, 'success');
      [...form.children].forEach((child) => {
        if (child !== box) {
          child.hidden = true;
        }
      });
      box.focus();
      return;
    }

    status(form, '', 'danger').firstChild.textContent = answer.message || '';
    if (answer.errors) {
      showErrors(form, answer.errors);
    } else {
      form.querySelector('.gjsbuilder-form__status').focus();
    }
  });
}

document.querySelectorAll('form.gjsbuilder-form__form').forEach(bind);
