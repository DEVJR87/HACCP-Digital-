import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { auth, db } from '../lib/firebase';
import { onAuthStateChanged, User, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';

interface AuthContextType {
  currentUser: User | null;
  companyId: string | null;
  loading: boolean;
  logout: () => Promise<void>;
  trialDaysLeft: number | null;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [trialDaysLeft, setTrialDaysLeft] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      
      if (user) {
        if (user.email === 'geral@restauranteojunior.pt') {
          setCompanyId('master_junior'); 
          setTrialDaysLeft(null);
          setLoading(false);
          return;
        }

        try {
          setCompanyId(user.uid); 
          const companyDoc = await getDoc(doc(db, 'companies', user.uid));
          
          if (companyDoc.exists()) {
            const data = companyDoc.data();
            
            if (data.status === 'trial') {
              const trialEnd = new Date(data.trialEndsAt);
              const now = new Date();
              
              if (now > trialEnd) {
                setTrialDaysLeft(0);
              } else {
                const diffTime = trialEnd.getTime() - now.getTime();
                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                setTrialDaysLeft(diffDays);
              }
            } else if (data.status === 'active') {
              setTrialDaysLeft(null);
            } else {
              setTrialDaysLeft(0);
            }
          }
        } catch (error) {
          console.error("Erro ao validar licença:", error);
        }
      } else {
        setCompanyId(null);
        setTrialDaysLeft(null);
      }
      
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const logout = () => signOut(auth);

  return (
    <AuthContext.Provider value={{ currentUser, companyId, loading, logout, trialDaysLeft }}>
      {!loading && children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);