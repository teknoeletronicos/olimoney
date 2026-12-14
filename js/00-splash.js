/* Animação curta de abertura do app (~1,3 s). Toque na tela para pular. */
"use strict";
(function(){
  const el = document.getElementById('splash'); if(!el) return;
  const reduz = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let fim = false;
  function sair(){
    if(fim) return; fim = true;
    el.classList.add('out');
    setTimeout(()=>el.remove(), 350);
  }
  el.addEventListener('pointerdown', sair);
  setTimeout(sair, reduz ? 500 : 1300);
})();
