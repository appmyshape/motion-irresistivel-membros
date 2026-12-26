(function () {
  var TOKEN_KEY = "mi_session_token";
  var app = document.getElementById("app");
  var token = null;
  try { token = localStorage.getItem(TOKEN_KEY); } catch (e) {}

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function logo() {
    return '<span class="logo" role="img" aria-label="Motion Irresistível"><span class="play">' +
      '<svg width="14" height="16" viewBox="0 0 14 16" aria-hidden="true"><path d="M1 1.5v13l12-6.5z" fill="#141503"/></svg></span>' +
      '<span>Motion Irresistível<small>by Perfil Irresistível</small></span></span>';
  }
  function api(path, body) {
    return fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body || {}),
    }).then(function (r) { return r.json(); });
  }
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src; s.onload = resolve; s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  window.__MI_AUDIO_CHUNKS__ = window.__MI_AUDIO_CHUNKS__ || {};
  window.__MI_LOAD_AUDIO__ = function (code) {
    var map = window.__MI_AUDIO_MAP__ || {};
    var idx = map[code];
    if (idx === undefined) return Promise.reject(new Error("sem áudio"));
    if (window.__MI_AUDIO_CHUNKS__[idx] && window.__MI_AUDIO_CHUNKS__[idx][code]) {
      return Promise.resolve(window.__MI_AUDIO_CHUNKS__[idx][code]);
    }
    return loadScript("assets/audio-" + String(idx).padStart(2, "0") + ".js").then(function () {
      var src = window.__MI_AUDIO_CHUNKS__[idx] && window.__MI_AUDIO_CHUNKS__[idx][code];
      if (!src) throw new Error("sem áudio");
      return src;
    });
  };

  function renderLogin() {
    app.innerHTML =
      '<main class="mi-login">' + logo() +
      '<div><h1>Área de <span class="accent">membros</span></h1>' +
      '<p class="lead" style="margin-top:12px">Motions cinematográficos com foto real, narração em português do Brasil, prompt e código Remotion. Entre com o e-mail que você usou na compra.</p></div>' +
      '<form class="mi-glass" id="f-email"><label for="mi-email">E-mail da compra</label>' +
      '<input id="mi-email" type="email" autocomplete="email" inputmode="email" placeholder="voce@email.com">' +
      '<button type="submit" class="mi-btn">Receber código de acesso</button>' +
      '<p class="mi-msg" id="msg" role="status"></p></form>' +
      '<form class="mi-glass" id="f-code" hidden><label id="code-label" for="mi-code">Código</label>' +
      '<input id="mi-code" class="mi-code" inputmode="numeric" autocomplete="one-time-code" maxlength="12" placeholder="000000">' +
      '<button type="submit" class="mi-btn">Entrar na biblioteca</button>' +
      '<button type="button" class="mi-btn-ghost" id="back">Usar outro e-mail</button>' +
      '<p class="mi-msg" id="msg2" role="status"></p></form>' +
      '<p class="mi-hint">Comprou agora? Entre com o e-mail da compra — a liberação é automática após o pagamento aprovado. Código não chegou? Confira o spam.</p></main>';

    var email = "";
    document.getElementById("f-email").addEventListener("submit", function (e) {
      e.preventDefault();
      email = document.getElementById("mi-email").value.trim().toLowerCase();
      var msg = document.getElementById("msg");
      if (!email.includes("@")) { msg.className = "mi-msg err"; msg.textContent = "Digite seu e-mail para receber o código de acesso."; return; }
      msg.className = "mi-msg"; msg.textContent = "Enviando…";
      api("/api/auth", { action: "requestCode", email: email }).then(function (r) {
        msg.className = "mi-msg " + (r.ok ? "ok" : "err");
        msg.textContent = r.message || "";
        if (r.ok) {
          document.getElementById("f-email").hidden = true;
          document.getElementById("f-code").hidden = false;
          document.getElementById("code-label").textContent = "Código para " + email;
        }
      }).catch(function () { msg.className = "mi-msg err"; msg.textContent = "Não consegui enviar o código agora. Tente de novo."; });
    });
    document.getElementById("back").addEventListener("click", renderLogin);
    document.getElementById("f-code").addEventListener("submit", function (e) {
      e.preventDefault();
      var code = document.getElementById("mi-code").value.trim();
      var msg = document.getElementById("msg2");
      msg.className = "mi-msg"; msg.textContent = "Conferindo…";
      api("/api/auth", { action: "verifyCode", email: email, code: code }).then(function (r) {
        if (r.ok && r.token) {
          token = r.token;
          try { localStorage.setItem(TOKEN_KEY, token); } catch (err) {}
          boot();
        } else {
          msg.className = "mi-msg err"; msg.textContent = r.message || "Código incorreto.";
        }
      }).catch(function () { msg.className = "mi-msg err"; msg.textContent = "Não consegui conferir o código agora."; });
    });
  }

  function renderLibrary(data) {
    app.innerHTML = '<div id="lib"></div>' +
      '<div class="mi-adminbar">' +
      (data.role === "admin" ? '<button type="button" class="green" id="open-panel">Painel do administrador</button>' : "") +
      '<button type="button" id="logout">Sair</button></div><div id="panel"></div>';
    document.getElementById("logout").addEventListener("click", function () {
      token = null;
      try { localStorage.removeItem(TOKEN_KEY); } catch (e) {}
      renderLogin();
    });
    if (data.role === "admin") {
      document.getElementById("open-panel").addEventListener("click", renderPanel);
    }
    Promise.all([
      loadScript("assets/photos-00.js"),
      loadScript("assets/audio-map.js"),
      loadScript("assets/library.js"),
    ]).then(function () {
      window.__MI_ASSETS__ = { photos: window.__MI_PHOTOS__ || {}, audio: {} };
      window.__MI_CUSTOM__ = data.customMotions || [];
      var el = document.getElementById("lib");
      el.innerHTML = window.__MI_LIBRARY__.html;
      var s = document.createElement("script");
      s.textContent = window.__MI_LIBRARY__.js;
      el.appendChild(s);
    }).catch(function () {
      document.getElementById("lib").innerHTML = '<main class="mi-login">' + logo() + '<p class="lead">Não consegui carregar a biblioteca agora. Atualize a página.</p></main>';
    });
  }

  function fmtDate(iso) {
    if (!iso) return "—";
    return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  }

  function renderPanel() {
    var panel = document.getElementById("panel");
    panel.innerHTML = '<div class="mi-panel"><div class="mi-panel-inner"><p class="sub">Carregando o painel…</p></div></div>';
    api("/api/admin", { action: "overview", token: token }).then(function (d) {
      if (!d.ok) { panel.innerHTML = ""; return; }
      var members = d.members.map(function (m) {
        var meta = m.role === "admin" ? "Administrador · sempre liberado"
          : (m.source === "cakto" ? "via Cakto" : "manual") + " · primeiro acesso " + fmtDate(m.createdAt) + " · último " + fmtDate(m.lastLoginAt);
        var btn = m.role === "admin" ? "" :
          (m.status === "active"
            ? '<button type="button" data-block="' + esc(m.email) + '">Bloquear</button>'
            : '<button type="button" class="green" data-unblock="' + esc(m.email) + '">Desbloquear</button>');
        return '<div class="mi-row"><div class="grow"><div class="email">' + esc(m.email) + '</div><div class="meta">' + esc(meta) + '</div></div>' +
          '<span class="mi-pill ' + (m.status === "active" ? "on" : "off") + '">' + (m.status === "active" ? "com acesso" : "bloqueado") + "</span>" + btn + "</div>";
      }).join("");
      var codes = d.pendingCodes.length
        ? "<h3>Códigos de login pendentes</h3><p class='sub'>Se o e-mail automático falhar para alguém, passe o código manualmente:</p>" +
          d.pendingCodes.map(function (c) {
            return '<div class="mi-row"><div class="grow"><div class="email">' + esc(c.email) + '</div><div class="meta">vale até ' + fmtDate(c.expiresAt) + '</div></div><span class="mi-code-chip">' + esc(c.code) + "</span></div>";
          }).join("")
        : "";
      var events = d.events.map(function (e) {
        return '<div class="mi-row"><div class="grow"><div class="email">' + esc(e.email) + '</div><div class="meta">' + esc(e.event) + " · " + esc(e.result) + " · " + fmtDate(e.createdAt) + "</div></div></div>";
      }).join("");
      var customs = (d.customMotions || []).map(function (c) {
        return '<div class="mi-row"><div class="grow"><div class="email">' + esc(c.title) + '</div><div class="meta">' + esc(c.niche) + " · " + esc(c.status) + '</div></div><button type="button" data-del-motion="' + c.id + '">Excluir</button></div>';
      }).join("");

      panel.innerHTML =
        '<div class="mi-panel" role="region" aria-label="Painel do administrador"><div class="mi-panel-inner">' +
        '<button type="button" class="mi-btn-ghost" id="close-panel" style="margin-top:0">← Voltar para a biblioteca</button>' +
        '<h2>Painel do <span class="accent">administrador</span></h2>' +
        '<p class="sub">Só você vê este painel. Compra aprovada na Cakto libera o e-mail automaticamente; reembolso/chargeback bloqueia. Seu e-mail sempre abre e nunca é bloqueado.</p>' +
        '<p class="mi-msg ok" id="panel-notice" role="status"></p>' +
        '<div class="mi-stats"><div class="mi-stat"><b>' + d.counts.total + '</b><span>membros na lista</span></div>' +
        '<div class="mi-stat"><b>' + d.counts.active + '</b><span>com acesso</span></div>' +
        '<div class="mi-stat"><b>' + d.counts.revoked + '</b><span>bloqueados</span></div></div>' +
        "<h3>Liberar ou bloquear um e-mail</h3>" +
        '<form class="mi-form" id="f-access" style="margin-bottom:8px"><input type="email" id="access-email" placeholder="email@cliente.com" aria-label="E-mail">' +
        '<button type="submit" class="mi-btn" name="op" value="active">Liberar</button>' +
        '<button type="submit" class="mi-btn" name="op" value="revoked">Bloquear</button></form>' +
        "<h3>Membros</h3>" + (members || '<p class="sub">Nenhum membro ainda. A primeira compra aprovada aparece aqui sozinha.</p>') +
        codes +
        "<h3>Adicionar motion (prompt + vídeo)</h3>" +
        '<form id="f-motion" class="mi-form" style="flex-direction:column;align-items:stretch">' +
        '<input id="m-title" placeholder="Título do motion" required>' +
        '<input id="m-niche" placeholder="Nicho (ex.: Hamburgueria)">' +
        '<input id="m-video" placeholder="Link direto do vídeo MP4 (opcional)">' +
        '<textarea id="m-prompt" placeholder="Prompt completo do motion" required rows="5" style="border-radius:14px;padding:14px;background:rgba(0,0,0,.45);color:#fff;border:1px solid var(--glass-border)"></textarea>' +
        '<button type="submit" class="mi-btn">Publicar na biblioteca</button></form>' +
        (customs ? "<h3>Motions adicionados por você</h3>" + customs : "") +
        "<h3>Últimos movimentos</h3>" + (events || '<p class="sub">Nenhum movimento ainda.</p>') +
        "</div></div>";

      document.getElementById("close-panel").addEventListener("click", function () { panel.innerHTML = ""; });
      function notice(t) { document.getElementById("panel-notice").textContent = t; }
      function setAccess(email, status) {
        api("/api/admin", { action: "setAccess", token: token, email: email, status: status }).then(function (r) {
          notice(r.result || r.message || ""); setTimeout(renderPanel, 600);
        });
      }
      panel.querySelectorAll("[data-block]").forEach(function (b) {
        b.addEventListener("click", function () { if (confirm("Bloquear " + b.dataset.block + "? O acesso cai agora.")) setAccess(b.dataset.block, "revoked"); });
      });
      panel.querySelectorAll("[data-unblock]").forEach(function (b) {
        b.addEventListener("click", function () { setAccess(b.dataset.unblock, "active"); });
      });
      panel.querySelectorAll("[data-del-motion]").forEach(function (b) {
        b.addEventListener("click", function () {
          api("/api/admin", { action: "deleteMotion", token: token, id: Number(b.dataset.delMotion) }).then(renderPanel);
        });
      });
      document.getElementById("f-access").addEventListener("submit", function (e) {
        e.preventDefault();
        var op = e.submitter ? e.submitter.value : "active";
        setAccess(document.getElementById("access-email").value.trim().toLowerCase(), op);
      });
      document.getElementById("f-motion").addEventListener("submit", function (e) {
        e.preventDefault();
        api("/api/admin", {
          action: "addMotion", token: token,
          title: document.getElementById("m-title").value,
          niche: document.getElementById("m-niche").value,
          videoUrl: document.getElementById("m-video").value,
          prompt: document.getElementById("m-prompt").value,
          status: "published",
        }).then(function (r) { notice(r.result || r.message || ""); setTimeout(renderPanel, 600); });
      });
    }).catch(function () { panel.innerHTML = ""; });
  }

  function boot() {
    if (!token) { renderLogin(); return; }
    app.innerHTML = '<main class="mi-login">' + logo() + '<p class="lead">Abrindo sua biblioteca…</p></main>';
    api("/api/auth", { action: "check", token: token }).then(function (d) {
      if (d.ok) renderLibrary(d);
      else { token = null; try { localStorage.removeItem(TOKEN_KEY); } catch (e) {} renderLogin(); }
    }).catch(renderLogin);
  }
  boot();
})();
