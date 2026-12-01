export default async function Login({ searchParams }: PageProps<"/login">) {
  const { erro } = await searchParams;
  return (
    <main className="flex flex-1 items-center justify-center px-6">
      <form action="/api/login" method="post" className="w-full max-w-[340px]">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-brand">@souteacherana · YouTube</p>
        <h1 className="mt-3 font-serif text-4xl font-extrabold tracking-tight text-navy">Lives da semana</h1>
        <label className="mt-10 block text-[13px] font-medium text-muted" htmlFor="senha">
          Senha
        </label>
        <input
          id="senha"
          name="senha"
          type="password"
          autoFocus
          required
          className="mt-2 w-full border-b border-navy/40 bg-transparent py-2 text-lg outline-none focus:border-navy"
        />
        {erro && <p className="mt-3 text-[13px] text-brand">{erro === "senha" ? "Senha incorreta." : "APP_PASSWORD/SESSION_SECRET não configurados."}</p>}
        <button className="mt-8 w-full rounded-full bg-navy py-3 text-sm font-semibold text-white transition hover:bg-[color-mix(in_oklch,var(--navy)_80%,black)]">
          Entrar
        </button>
      </form>
    </main>
  );
}
