import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { auth, db } from '../lib/firebase';
import { onAuthStateChanged, User, signOut } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';

export type SubscriptionPlan = 'trial' | 'mensal' | 'trimestral' | 'anual' | 'vitalicio' | null;

interface AuthContextType {
  currentUser: User | null;
  companyId: string | null;
  loading: boolean;
  logout: () => Promise<void>;
  trialDaysLeft: number | null;
  subscriptionPlan: SubscriptionPlan;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [trialDaysLeft, setTrialDaysLeft] = useState<number | null>(null);
  const [subscriptionPlan, setSubscriptionPlan] = useState<SubscriptionPlan>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubscribeCompany: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (unsubscribeCompany) {
        unsubscribeCompany();
        unsubscribeCompany = null;
      }

      setCurrentUser(user);
      
      if (user) {
        if (user.email === 'geral@restauranteojunior.pt') {
          setCompanyId('master_junior'); 
          setTrialDaysLeft(null);
          setSubscriptionPlan('vitalicio');
          setLoading(false);
          return;
        }

        setCompanyId(user.uid);
        let lastKey = '';

        unsubscribeCompany = onSnapshot(
          doc(db, 'companies', user.uid),
          (companyDoc) => {
            if (companyDoc.exists()) {
              const data = companyDoc.data();
              const currentKey = `${data.status || ''}_${data.trialEndsAt || ''}_${data.plan || ''}`;
              if (currentKey !== lastKey) {
                lastKey = currentKey;

                if (data.status === 'trial') {
                  const trialEnd = new Date(data.trialEndsAt);
                  const now = new Date();
                  
                  let diffDays = 0;
                  if (now <= trialEnd) {
                    const diffTime = trialEnd.getTime() - now.getTime();
                    diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                  }
                  setTrialDaysLeft(diffDays);

                  if (data.plan) {
                    setSubscriptionPlan(data.plan as SubscriptionPlan);
                  } else {
                    setSubscriptionPlan(diffDays > 7 ? 'mensal' : 'trial');
                  }
                } else if (data.status === 'active') {
                  setTrialDaysLeft(null);
                  setSubscriptionPlan('vitalicio');
                } else {
                  setTrialDaysLeft(0);
                  setSubscriptionPlan((data.plan as SubscriptionPlan) || 'trial');
                }
              }
            }
            setLoading(false);
          },
          (error) => {
            console.error("Erro ao validar licença:", error);
            setLoading(false);
          }
        );
      } else {
        setCompanyId(null);
        setTrialDaysLeft(null);
        setSubscriptionPlan(null);
        setLoading(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeCompany) unsubscribeCompany();
    };
  }, []);

  const logout = () => signOut(auth);

  return (
    <AuthContext.Provider value={{ currentUser, companyId, loading, logout, trialDaysLeft, subscriptionPlan }}>
      {!loading && children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);