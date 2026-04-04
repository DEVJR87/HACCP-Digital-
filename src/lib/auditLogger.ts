import { collection, addDoc } from 'firebase/firestore';
import { db } from './firebase';

export const logAudit = async (
  companyId: string,
  userEmail: string,
  module: string,
  action: 'EDITOU' | 'APAGOU',
  details: string,
  oldData?: any,
  newData?: any
) => {
  try {
    await addDoc(collection(db, 'audit_logs'), {
      companyId,
      userEmail,
      module,
      action,
      details,
      oldData: oldData || null,
      newData: newData || null,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error('Erro ao guardar registo de auditoria', err);
  }
};
