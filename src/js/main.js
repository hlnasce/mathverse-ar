import { App } from './ui/app.js';

new App(document).start().catch((err) => {
  console.error('Falha ao iniciar o MATHVERSE AR:', err);
  const status = document.getElementById('home-status');
  if (status) status.textContent = 'Ocorreu um erro ao iniciar a aplicação.';
});