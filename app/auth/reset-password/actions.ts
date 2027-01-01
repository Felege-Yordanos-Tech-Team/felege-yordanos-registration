import { redirect } from 'next/navigation';

export async function requestPasswordReset(formData: FormData): Promise<void> {
  void formData;
  redirect('/auth/reset-password');
}

export async function resetPassword(formData: FormData): Promise<void> {
  void formData;
  redirect('/auth/reset-password');
}
