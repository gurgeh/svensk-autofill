// The first alias doubles as the menu label.
const fieldNames = {
  "given-name": ["Förnamn", "Tilltalsnamn", "First name", "firstName"],
  "family-name": ["Efternamn", "Last name", "lastName", "Surname"],
  "name": ["Fullständigt namn", "För- och efternamn", "Full name", "fullName"],
  "email": ["E-post", "E-postadress", "Epost", "Epostadress", "Mejladress", "Email", "E-mail"],
  "tel": ["Telefonnummer", "Mobilnummer", "Telefon", "Mobiltelefon", "Mobil"],
  "organization": ["Företagsnamn", "Företag", "Organisation"],
  "street-address": ["Gatuadress", "Adress", "Leveransadress", "Fakturaadress", "Street address"],
  "address-line1": ["Adressrad 1", "Adress 1", "addressLine1"],
  "address-line2": ["Adressrad 2", "Adress 2", "Adresskomplement", "addressLine2"],
  "postal-code": ["Postnummer", "Postnr", "Postnr.", "postalCode", "zipCode"],
  "address-level2": ["Postort", "Ort", "Stad", "City"],
  "country-name": ["Land", "Landsnamn", "Country name"],
  "cc-name": ["Kortinnehavare", "Namn på kortet"],
  "cc-number": ["Kortnummer"],
  "cc-exp": ["Giltighetstid (MM/ÅÅ)", "MM/ÅÅ"],
  "cc-exp-month": ["Utgångsmånad"],
  "cc-exp-year": ["Utgångsår"],
  "cc-csc": ["Kortets säkerhetskod", "CVC", "CVV"]
};
const normalize = text => (text || "").normalize("NFC").trim()
  .replace(/[\s*:]+$/u, "").replace(/\s+/gu, " ").toLocaleLowerCase("sv");
const aliases = new Map(Object.entries(fieldNames).flatMap(([type, names]) =>
  names.map(name => [normalize(name), type])));
