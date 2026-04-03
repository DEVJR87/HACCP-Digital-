import { useState, FormEvent } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { useNavigate } from 'react-router-dom';
import { ClipboardCheck, AlertCircle } from 'lucide-react';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      navigate('/');
    } catch (err: any) {
      if (err.code === 'auth/invalid-credential') {
        setError('Email ou password incorretos.');
      } else {
        setError('Erro ao iniciar sessão. Verifique se ativou o Email/Password na consola do Firebase.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4">
      <div className="mb-8 flex flex-col items-center">
        <div className="bg-blue-600 p-4 rounded-2xl mb-4 shadow-lg shadow-blue-200">
          <ClipboardCheck className="text-white" size={48} />
        </div>
        <h1 className="text-3xl font-bold text-slate-900">HACCP Digital</h1>
        <p className="text-slate-500 mt-2">Acesso Reservado à Gerência</p>
      </div>
      
      <form onSubmit={handleLogin} className="bg-white p-8 rounded-2xl shadow-sm border border-slate-100 w-full max-w-md space-y-6">
        {error && (
          <div className="p-4 bg-red-50 text-red-700 rounded-xl flex items-start gap-3 text-sm border border-red-100">
            <AlertCircle size={20} className="shrink-0 mt-0.5" /> 
            <p>{error}</p>
          </div>
        )}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">Email do Gerente</label>
          <input 
            type="email" 
            required 
            className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all" 
            value={email} 
            onChange={e => setEmail(e.target.value)} 
            placeholder="gerente@restaurante.pt"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">Password</label>
          <input 
            type="password" 
            required 
            className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all" 
            value={password} 
            onChange={e => setPassword(e.target.value)} 
            placeholder="••••••••"
          />
        </div>
        <button 
          type="submit" 
          disabled={loading}
          className="w-full py-3.5 bg-blue-600 text-white rounded-xl font-medium hover:bg-blue-700 transition-colors disabled:opacity-70"
        >
          {loading ? 'A entrar...' : 'Entrar no Sistema'}
        </button>
      </form>
    </div>
  );
}
