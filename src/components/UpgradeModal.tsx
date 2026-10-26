import { ShieldCheck, CheckCircle2, Crown, CreditCard, ChevronLeft, X } from 'lucide-react';

interface UpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  userEmail?: string | null;
}

export default function UpgradeModal({ isOpen, onClose, userEmail }: UpgradeModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-slate-900/90 backdrop-blur-sm flex items-center justify-center z-[200] p-4 animate-in fade-in duration-300"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-[2.5rem] shadow-[0_0_80px_rgba(0,0,0,0.5)] max-w-6xl w-full max-h-[92vh] overflow-y-auto relative p-6 sm:p-12 pb-12 sm:pb-16 text-center border border-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-6 right-6 sm:top-10 sm:right-10 text-slate-400 hover:text-red-500 bg-slate-100 hover:bg-slate-200 p-3 rounded-full transition-all z-[210]"
          title="Fechar"
        >
          <X size={28} />
        </button>

        <div className="inline-flex items-center justify-center p-4 bg-amber-400 rounded-3xl mb-6 shadow-xl shadow-amber-200/50 text-slate-900 mt-2">
          <ShieldCheck size={40} />
        </div>
        <h2 className="text-3xl sm:text-5xl font-black text-slate-900 mb-4 tracking-tight">
          Faça o Upgrade para Premium
        </h2>
        <p className="text-slate-500 mb-12 max-w-2xl mx-auto text-lg leading-relaxed">
          Liberte todo o potencial do seu restaurante. HACCP 100% digital, sem falhas e à prova de multas.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-12 text-left">
          {/* PLANO MENSAL */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200 flex flex-col hover:border-slate-300 hover:shadow-xl hover:-translate-y-1 transition-all duration-300 group shadow-sm">
            <h3 className="text-slate-800 font-bold text-xl mb-2">Mensal</h3>
            <div className="flex items-baseline gap-1 mb-8">
              <span className="text-4xl font-black text-slate-900">29,90€</span>
              <span className="text-slate-500 font-medium">/mês</span>
            </div>
            <ul className="space-y-3 mb-6 flex-1 text-slate-600 text-sm">
              <li className="flex gap-2 font-medium">
                <CheckCircle2 size={18} className="text-blue-500 shrink-0" /> Registos Ilimitados
              </li>
              <li className="flex gap-2 font-medium">
                <CheckCircle2 size={18} className="text-blue-500 shrink-0" /> PDFs Automáticos
              </li>
            </ul>
          </div>

          {/* PLANO TRIMESTRAL */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200 flex flex-col hover:border-slate-300 hover:shadow-xl hover:-translate-y-1 transition-all duration-300 group shadow-sm">
            <h3 className="text-slate-800 font-bold text-xl mb-2">Trimestral</h3>
            <div className="flex items-baseline gap-1 mb-8">
              <span className="text-4xl font-black text-slate-900">79,90€</span>
              <span className="text-slate-500 font-medium">/trim</span>
            </div>
            <ul className="space-y-3 mb-6 flex-1 text-slate-600 text-sm">
              <li className="flex gap-2 font-medium">
                <CheckCircle2 size={18} className="text-blue-500 shrink-0" /> Registos Ilimitados
              </li>
              <li className="flex gap-2 font-medium">
                <CheckCircle2 size={18} className="text-blue-500 shrink-0" /> PDFs Automáticos
              </li>
            </ul>
          </div>

          {/* PLANO ANUAL */}
          <div className="bg-gradient-to-b from-blue-50 to-white p-6 rounded-3xl border-2 border-blue-600 flex flex-col relative ring-8 ring-blue-600/10 shadow-2xl transform lg:scale-105 z-10">
            <div className="absolute -top-4 left-1/2 -translate-x-1/2 bg-blue-600 text-white text-[10px] font-black px-4 py-1.5 rounded-full uppercase tracking-widest shadow-md">
              Mais Escolhido
            </div>
            <h3 className="text-slate-900 font-bold text-xl mb-2 mt-2">Anual</h3>
            <div className="flex items-baseline gap-1 mb-2">
              <span className="text-5xl font-black text-blue-600">329,90€</span>
              <span className="text-slate-500 font-medium">/ano</span>
            </div>
            <div className="text-[10px] bg-amber-100 text-amber-800 font-black px-3 py-1.5 rounded-lg mb-6 w-max border border-amber-200">
              Oferta Imediata
            </div>
            <ul className="space-y-4 mb-6 flex-1 text-slate-700 text-sm font-medium">
              <li className="flex gap-2">
                <CheckCircle2 size={18} className="text-blue-600 shrink-0" /> Suporte VIP prioritário
              </li>
              <li className="flex gap-2">
                <CheckCircle2 size={18} className="text-blue-600 shrink-0" /> Registos Ilimitados
              </li>
              <li className="flex gap-2">
                <CheckCircle2 size={18} className="text-blue-600 shrink-0" /> Exportação PDF ASAE
              </li>
            </ul>
          </div>

          {/* PLANO VITALÍCIO */}
          <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-6 rounded-3xl border border-slate-700 flex flex-col relative overflow-hidden shadow-[0_10px_40px_rgba(0,0,0,0.3)] hover:shadow-[0_15px_50px_rgba(251,191,36,0.15)] transition-all duration-300">
            <div className="absolute top-0 right-0 w-32 h-32 bg-amber-400/10 rounded-bl-full blur-xl"></div>
            <h3 className="text-white font-bold text-xl mb-2 flex items-center gap-2 relative z-10">
              <Crown size={20} className="text-amber-400 drop-shadow-[0_0_10px_rgba(251,191,36,0.5)]" /> Vitalício
            </h3>
            <div className="flex items-baseline gap-1 mb-8 relative z-10">
              <span className="text-4xl font-black text-white">1490€</span>
              <span className="text-slate-400 font-medium">/único</span>
            </div>
            <ul className="space-y-3 mb-6 flex-1 text-slate-300 text-sm relative z-10">
              <li className="flex gap-2">
                <CheckCircle2 size={18} className="text-amber-400 shrink-0" /> Sem Mensalidades
              </li>
              <li className="flex gap-2">
                <CheckCircle2 size={18} className="text-amber-400 shrink-0" /> Atualizações Infinitas
              </li>
              <li className="flex gap-2">
                <CheckCircle2 size={18} className="text-amber-400 shrink-0" /> Destaque no Suporte
              </li>
            </ul>
          </div>
        </div>

        <div className="bg-slate-900 p-8 sm:p-10 rounded-[2.5rem] text-left text-white max-w-4xl mx-auto shadow-2xl relative overflow-hidden mb-10">
          <div className="absolute top-0 left-0 w-2 bg-amber-400 h-full"></div>
          <h4 className="font-bold flex items-center gap-3 mb-8 text-amber-400 text-xl">
            <CreditCard size={28} /> Como ativar a sua conta Premium:
          </h4>
          <ol className="space-y-6 text-lg text-slate-300">
            <li className="flex items-start gap-4">
              <span className="text-slate-500 font-black text-2xl mt-[-4px]">1.</span>
              <span>
                Efetue o pagamento por <strong>MBWay</strong> para o número:{' '}
                <span className="bg-slate-800 text-amber-400 font-mono font-bold px-4 py-2 rounded-xl border border-slate-700 ml-2 shadow-inner tracking-widest inline-block mt-1 sm:mt-0">
                  964 634 672
                </span>
              </span>
            </li>
            <li className="flex items-start gap-4">
              <span className="text-slate-500 font-black text-2xl mt-[-4px]">2.</span>
              <span>
                Envie o comprovativo pelo WhatsApp com o email:{' '}
                <strong className="bg-slate-800 text-white px-3 py-1 rounded-lg border border-slate-700 break-all inline-block mt-1 sm:mt-0">
                  {userEmail}
                </strong>
              </span>
            </li>
          </ol>
        </div>

        <div className="flex flex-col items-center gap-5 mt-6">
          <button
            onClick={onClose}
            className="flex items-center gap-2 text-slate-500 hover:text-slate-900 font-bold transition-colors text-lg bg-slate-100 px-8 py-4 rounded-2xl hover:bg-slate-200"
          >
            <ChevronLeft size={24} /> Voltar
          </button>
          <p className="text-xs font-bold text-slate-400 tracking-widest uppercase">
            Sistema desenvolvido por JuniorDev - Todos os direitos reservados.
          </p>
        </div>
      </div>
    </div>
  );
}
