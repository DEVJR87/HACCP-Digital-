import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mail, Lock, Store, Loader2, AlertCircle, ArrowRight, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import { doc, setDoc, getDoc } from 'firebase/firestore'; 
import { auth, db } from '../lib/firebase';

export default function Login() {
  const navigate = useNavigate();
  const [isRegistering, setIsRegistering] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [restaurantName, setRestaurantName] = useState('');
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resetMessage, setResetMessage] = useState('');

  const handleResetPassword = async () => {
    if (!email) {
      setError('Por favor, insira o seu email para recuperar a senha.');
      return;
    }
    try {
      setLoading(true);
      setError('');
      await sendPasswordResetEmail(auth, email);
      setResetMessage('Email de recuperação enviado! Verifique a sua caixa de entrada (e a pasta de Spam/Lixo Eletrónico).');
    } catch (err: any) {
      console.error(err);
      if (err.code === 'auth/user-not-found') {
        setError('Não existe nenhuma conta com este email.');
      } else {
        setError('Erro ao enviar email de recuperação. Tente novamente.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResetMessage('');
    setLoading(true);

    try {
      if (isRegistering) {
        if (!restaurantName) throw new Error('Por favor, insira o nome do restaurante.');
        
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;

        const trialEndDate = new Date();
        trialEndDate.setDate(trialEndDate.getDate() + 7);

        // Registo SaaS na Base de Dados
        await setDoc(doc(db, 'companies', user.uid), {
          companyName: restaurantName,
          email: email,
          status: 'trial',
          trialEndsAt: trialEndDate.toISOString(),
          createdAt: new Date().toISOString()
        });
        
        navigate('/');
      } else {
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;

        // ====================================================================
        // SISTEMA DE AUTO-CURA: BLINDADO CONTRA FRAUDES DE TEMPO
        // ====================================================================
        if (user.email !== 'geral@restauranteojunior.pt') {
          const docRef = doc(db, 'companies', user.uid);
          const docSnap = await getDoc(docRef);
          
          // Se o documento não existir (por falha de net, cota antiga, ou fraude)
          if (!docSnap.exists()) {
            // Vai buscar a data REAL em que a conta foi criada no Firebase
            const creationTime = user.metadata.creationTime ? new Date(user.metadata.creationTime) : new Date();
            
            // Soma 7 dias a essa data de criação (e não a "hoje")
            const trialEndDate = new Date(creationTime);
            trialEndDate.setDate(trialEndDate.getDate() + 7);

            await setDoc(docRef, {
              companyName: `Restaurante (${email.split('@')[0]})`,
              email: user.email,
              status: 'trial',
              trialEndsAt: trialEndDate.toISOString(),
              createdAt: creationTime.toISOString()
            });
          }
        }
        
        navigate('/');
      }
    } catch (err: any) {
      console.error(err);
      if (err.code === 'auth/email-already-in-use') setError('Este email já está registado.');
      else if (err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') setError('Email ou password incorretos.');
      else setError('Ocorreu um erro no acesso. Verifique as credenciais.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col justify-center items-center p-4 relative overflow-hidden">
      <div className="absolute top-[-10%] left-[-10%] w-96 h-96 bg-blue-600/20 rounded-full blur-3xl"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 bg-emerald-600/20 rounded-full blur-3xl"></div>

      <div className="w-full max-w-md z-10">
        <div className="text-center mb-8">
          <div className="bg-white p-3 rounded-2xl inline-block shadow-lg mb-4">
            <img src="/logo.png" alt="Logótipo" className="w-20 h-20 object-contain" />
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">HACCP Digital</h1>
          <p className="text-slate-400">
            {isRegistering ? 'Registe o seu restaurante agora.' : 'Bem-vindo de volta.'}
          </p>
        </div>

        <div className="bg-white rounded-2xl shadow-2xl overflow-hidden">
          {isRegistering && (
            <div className="bg-emerald-50 p-4 border-b border-emerald-100 flex items-start gap-3">
              <ShieldCheck className="text-emerald-600 shrink-0 mt-0.5" size={20} />
              <div>
                <p className="text-sm font-bold text-emerald-800">7 Dias de Teste Grátis</p>
                <p className="text-xs text-emerald-600 mt-0.5">Explore todas as funcionalidades sem compromisso.</p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-5">
            {isRegistering && (
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">Nome do Restaurante</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400"><Store size={18} /></div>
                  <input type="text" required className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all text-sm" placeholder="Ex: Restaurante O Júnior" value={restaurantName} onChange={(e) => setRestaurantName(e.target.value)} />
                </div>
              </div>
            )}

            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5">Email</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400"><Mail size={18} /></div>
                <input type="email" required className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all text-sm" placeholder="geral@restaurante.pt" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="block text-sm font-bold text-slate-700">Password</label>
                {!isRegistering && (
                  <button 
                    type="button" 
                    onClick={handleResetPassword}
                    className="text-xs font-bold text-blue-600 hover:text-blue-800 transition-colors"
                  >
                    Esqueceu-se da senha?
                  </button>
                )}
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400"><Lock size={18} /></div>
                <input type="password" required className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all text-sm" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
            </div>

            {error && (
              <div className="p-3 bg-red-50 border border-red-100 rounded-lg flex items-center gap-2 text-red-600 text-sm font-bold">
                <AlertCircle size={16} /> {error}
              </div>
            )}

            {resetMessage && (
              <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-lg flex items-center gap-2 text-emerald-700 text-sm font-bold">
                <CheckCircle2 size={16} /> {resetMessage}
              </div>
            )}

            <button type="submit" disabled={loading} className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-md transition-colors flex justify-center items-center gap-2 disabled:opacity-70">
              {loading ? <Loader2 size={20} className="animate-spin" /> : <>{isRegistering ? 'Começar Teste Grátis' : 'Entrar'}<ArrowRight size={18} /></>}
            </button>
          </form>
          
          <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 text-center">
            <button onClick={() => { setIsRegistering(!isRegistering); setError(''); }} className="text-sm font-bold text-blue-600 hover:text-blue-800 transition-colors">
              {isRegistering ? 'Já tem conta? Faça Login' : 'Ainda não tem conta? Registe-se e teste grátis'}
            </button>
          </div>
        </div>
        
        <p className="text-center text-slate-500 text-xs mt-6">
          © {new Date().getFullYear()} HACCP Digital. Todos os direitos reservados, sistema desenvolvido por JuniorDev
        </p>
      </div>
    </div>
  );
}
