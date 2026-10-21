import { foldText } from './searchText';

/** "Phạm Thu Hiền" → "PHAM THU HIEN": bank account holders as banks print them (same rule as the backend). */
export const holderName = (name) => foldText(name).toUpperCase().replace(/[^A-Z ]/g, ' ').trim().replace(/ +/g, ' ');
