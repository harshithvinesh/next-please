// The link that opens GPay, PhonePe or any other UPI app with the clinic, amount and token filled in.
export function upiLink({ upi, fee }, name, number) {
  const q = [['pn', name], ...(fee ? [['am', `${fee}.00`]] : []), ['cu', 'INR'], ['tn', `Token ${number}`]]
  return `upi://pay?pa=${upi}&${q.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}` // the @ stays as it is: some apps don't decode it
}
export const rupees = (fee) => `₹${fee.toLocaleString('en-IN')}`
