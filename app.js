// Tela de consentimento do AGENT-HUB (revisada pelo Bit, #021).
// Chave PÚBLICA (anon/publishable): preencher na hospedagem. Nunca colocar service_role aqui.
const SUPABASE_URL = "https://iesfrmvgdoraeyysmqle.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_rCBouJaAx4ReQztDHpVQUg_Kl4MD1D7";
// Únicos retornos aceitos (iguais aos cadastrados nos clientes do OAuth Server).
// O segundo é o do Claude Code, com --callback-port 8787 (só atende neste computador).
const RETORNOS_PERMITIDOS = [
  "https://claude.ai/api/mcp/auth_callback",
  "http://localhost:8787/callback",
];

// Contra clickjacking: a página não funciona dentro de um iframe.
if (window.top !== window.self) {
  document.body.textContent = "Abra esta página diretamente, fora de outro site.";
  throw new Error("enquadrada");
}

// Versão fixa (sem "@2" solto), para a página de senha não mudar sozinha.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.0";

const $ = (id) => document.getElementById(id);
const erro = (m) => { $("erro").textContent = m; };
const authId = new URLSearchParams(location.search).get("authorization_id");
const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, storage: sessionStorage },
});

async function mostrarConsentimento() {
  const { data, error } = await sb.auth.oauth.getAuthorizationDetails(authId);
  if (error || !data) return erro("Pedido inválido ou expirado. Volte ao app e tente de novo.");
  if (!("authorization_id" in data)) {
    // Já autorizado antes: o servidor devolve direto o redirect_url.
    await sb.auth.signOut({ scope: "local" });
    location.assign(data.redirect_url);
    return;
  }
  if (!RETORNOS_PERMITIDOS.includes(data.redirect_uri)) {
    // Retorno desconhecido: recusa sozinha, sem perguntar.
    await sb.auth.oauth.denyAuthorization(authId, { skipBrowserRedirect: true });
    await sb.auth.signOut({ scope: "local" });
    return erro("Este aplicativo não está autorizado a usar o AGENT-HUB.");
  }
  $("cliente").textContent = data.client?.name ?? "(sem nome)";
  $("redirect").textContent = data.redirect_uri;
  $("quem").textContent = data.user?.email ?? "";
  $("login").hidden = true;
  $("consent").hidden = false;
}

async function decidir(aprovar) {
  $("aprovar").disabled = true;
  $("negar").disabled = true;
  // skipBrowserRedirect: sem ele a biblioteca redireciona sozinha e o logout abaixo não roda.
  const opcoes = { skipBrowserRedirect: true };
  const { data, error } = aprovar
    ? await sb.auth.oauth.approveAuthorization(authId, opcoes)
    : await sb.auth.oauth.denyAuthorization(authId, opcoes);
  await sb.auth.signOut({ scope: "local" }); // limpa a sessão do navegador
  if (error || !data?.redirect_url) return erro("Não foi possível concluir. Volte ao app e tente de novo.");
  location.assign(data.redirect_url);
}

$("form-login").addEventListener("submit", async (e) => {
  e.preventDefault();
  erro("");
  const { error } = await sb.auth.signInWithPassword({
    email: $("email").value.trim(),
    password: $("senha").value,
  });
  $("senha").value = "";
  if (error) return erro("E-mail ou senha incorretos.");
  mostrarConsentimento();
});
$("aprovar").addEventListener("click", () => decidir(true));
$("negar").addEventListener("click", () => decidir(false));

if (!authId) {
  erro("Abra esta página pelo fluxo de conexão do Claude.");
} else {
  const { data } = await sb.auth.getSession();
  if (data?.session) mostrarConsentimento(); else $("login").hidden = false;
}
