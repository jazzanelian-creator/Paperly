// Login and registration forms.

/** Only allow redirects to our own pages (prevents "open redirect" links to other websites). */
function safeNextUrl() {
  const next = getQueryParam('next');
  return next && next.startsWith('/') && !next.startsWith('//') ? next : null;
}

document.addEventListener('DOMContentLoaded', () => {
  const message = document.getElementById('auth-message');
  const next = safeNextUrl();
  // keep the "next" page when switching between login and register
  for (const id of ['register-link', 'login-link']) {
    const link = document.getElementById(id);
    if (link && next) link.href += '?next=' + encodeURIComponent(next);
  }

  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    loginForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const email = loginForm.elements.email.value.trim();
      const password = loginForm.elements.password.value;
      if (!email || !password) {
        showError(message, new Error('Please enter your email and password.'));
        return;
      }
      try {
        const { user } = await api('/api/auth/login', { method: 'POST', body: { email, password } });
        window.location.href = next || (user.role === 'admin' ? '/admin' : '/');
      } catch (error) {
        showError(message, error);
      }
    });
  }

  const registerForm = document.getElementById('register-form');
  if (registerForm) {
    registerForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const f = registerForm.elements;
      const errors = [];
      if (f.full_name.value.trim().length < 3) errors.push('Please enter your full name (at least 3 characters).');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.value.trim())) errors.push('Please enter a valid email address.');
      if (f.password.value.length < 8 || !/[A-Za-z]/.test(f.password.value) || !/\d/.test(f.password.value)) {
        errors.push('Password must have at least 8 characters, including a letter and a digit.');
      }
      if (f.password.value !== f.password_confirm.value) errors.push('The two passwords do not match.');
      if (!document.getElementById('accept_terms').checked) errors.push('Please accept the Terms and Conditions and the Privacy Policy.');
      if (errors.length > 0) {
        showError(message, Object.assign(new Error('Please correct the form:'), { details: errors }));
        return;
      }
      try {
        await api('/api/auth/register', {
          method: 'POST',
          body: { full_name: f.full_name.value, email: f.email.value, password: f.password.value },
        });
        window.location.href = next || '/';
      } catch (error) {
        showError(message, error);
      }
    });
  }
});
