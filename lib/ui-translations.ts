import type {
  Locale,
} from "@/lib/i18n";

export type UiTranslations = {
  organizationCharityStatus: string;
  organizedBy: string;

  raised: string;
  of: string;
  donated: string;
  pauseRecentDonations: string;
  resumeRecentDonations: string;

  donate: string;
  share: string;

  securePaymentThroughStripe:
    string;

  showMore: string;
  showLess: string;

  communitySupport: string;
  contributions: string;
  contribution: string;

  recentSupport: string;
  seeAllContributions: string;

  browseLatestDonations: string;

  closeContributions: string;

  sortBy: string;
  mostRecent: string;
  highestAmount: string;

  monthly: string;
  oneTime: string;
  monthlySupporter: string;
  monthlySupporters: string;
  seeAllMonthlySupporters: string;
  closeMonthlySupporters: string;
  supporterGoal: string;
  joinAkramSupporters: string;
  supporterCountUnavailable: string;

  spreadTheWord: string;
  shareThisCampaign: string;
  closeShareDialog: string;

  email: string;

  copyLink: string;
  linkCopied: string;

  scanToOpen: string;
  scanDescription: string;

  makeYourDonation: string;
  everyGiftWorks: string;
  closeDonationForm: string;

  giveOnce: string;

  chooseYourGift: string;
  donationFrequency: string;
  donationAmount: string;

  recommended: string;

  enterAmount: string;

  displayNamePublicly: string;

  coverProcessingFees: string;

  addFeePrefix: string;
  addFeeSuffix: string;

  total: string;
  totalPerMonth: string;

  continueWith: string;
  selectAmountToContinue: string;

  changeCurrency: string;
  currencySheetTitle: string;
  searchCurrency: string;
  currencyEmpty: string;
  currencyUpdateFailed: string;
  useMinimumAmount: string;

  securePaymentByStripe: string;

  back: string;

  yourInformation: string;

  enterDetails: string;
  optionalDonorNamesHint: string;
  optionalFieldPlaceholder: string;

  firstName: string;
  lastName: string;
  emailAddress: string;
  phoneNumber: string;
  phonePlaceholder: string;
  phoneCountryCode: string;

  monthlyGift: string;
  oneTimeGift: string;

  includes: string;
  fee: string;

  openingCheckout: string;
  walletPreparing: string;
  applePayPreparing: string;
  googlePayPreparing: string;
  walletPreparingHint: string;
  walletDelayedHint: string;
  walletLoadFailed: string;
  retryWallet: string;
  walletAmountUpdating: string;
  continueSecureCheckout: string;
  continueSecurePayment: string;
  payWithCardOrApplePay: string;

  paymentProcessedStripe: string;

  errorSelectAmount: string;
  errorFirstName: string;
  errorLastName: string;
  errorEmail: string;
  errorValidEmail: string;
  errorValidPhone: string;
  errorValidAmount: string;
  errorCheckout: string;
  errorCheckoutTimeout: string;

  justNow: string;

  minuteAgo: (
    count: number,
  ) => string;

  hourAgo: (
    count: number,
  ) => string;

  dayAgo: (
    count: number,
  ) => string;
};

const en: UiTranslations = {
  pauseRecentDonations: "Pause recent donations",
  resumeRecentDonations: "Resume recent donations",
  organizationCharityStatus: "IRS-Recognized 501(c)(3) Charity",
  organizedBy:
    "Organized by",

  raised:
    "raised",

  of:
    "of",

  donated:
    "donated",

  donate:
    "Donate",

  share:
    "Share",

  securePaymentThroughStripe:
    "Secure payment through Stripe",

  showMore:
    "Show more",

  showLess:
    "Show less",

  communitySupport:
    "Community support",

  contributions:
    "Contributions",

  contribution:
    "contribution",

  recentSupport:
    "Recent support from people helping move this campaign forward.",

  seeAllContributions:
    "See all contributions",

  browseLatestDonations:
    "Browse the latest donations made to this campaign.",

  closeContributions:
    "Close contributions",

  sortBy:
    "Sort by",

  mostRecent:
    "Most recent",

  highestAmount:
    "Highest amount",

  monthly:
    "Monthly",
  oneTime: "One time",
  monthlySupporter: "Monthly Supporter",
  monthlySupporters: "Monthly Supporters",
  seeAllMonthlySupporters: "See all monthly supporters",
  closeMonthlySupporters: "Close monthly supporters",
  supporterGoal: "of our {goal} supporter goal",
  joinAkramSupporters: "Join us in helping more people like Akram",
  supporterCountUnavailable: "Supporter count is temporarily unavailable.",

  spreadTheWord:
    "Spread the word",

  shareThisCampaign:
    "Share this campaign",

  closeShareDialog:
    "Close share dialog",

  email:
    "Email",

  copyLink:
    "Copy link",

  linkCopied:
    "Link copied",

  scanToOpen:
    "Scan to open this campaign",

  scanDescription:
    "Use your phone camera to share the campaign in person.",

  makeYourDonation:
    "Make your donation",

  everyGiftWorks:
    "Every gift goes to work right away.",

  closeDonationForm:
    "Close donation form",

  giveOnce:
    "Give once",

  chooseYourGift:
    "Choose your gift",

  donationFrequency:
    "Donation frequency",

  donationAmount:
    "Donation amount",

  recommended:
    "Recommended",

  enterAmount:
    "Enter amount",

  displayNamePublicly:
    "Display my name publicly",

  coverProcessingFees:
    "Cover processing fees",

  addFeePrefix:
    "Add",

  addFeeSuffix:
    "to cover processing fees",

  total:
    "Total",

  totalPerMonth:
    "Total per month",

  continueWith:
    "Continue with",

  selectAmountToContinue:
    "Select an amount to continue",

  changeCurrency:
    "Change currency",

  currencySheetTitle:
    "Choose currency",

  searchCurrency:
    "Search currency",

  currencyEmpty:
    "No currency found",

  currencyUpdateFailed:
    "Unable to switch currency. Please try again.",

  useMinimumAmount:
    "Use {amount}",

  securePaymentByStripe:
  "Pay by Card",

  back:
    "Back",

  yourInformation:
    "Your information",

  enterDetails:
    "Enter your details to continue to secure checkout.",
  optionalDonorNamesHint: "First and last names are optional. Email is required.",
  optionalFieldPlaceholder: "Optional",

  firstName:
    "First name",

  lastName:
    "Last name",

  emailAddress:
    "Email address",

  phoneNumber:
    "Phone number (optional)",

  phonePlaceholder:
    "202 555 0123",

  phoneCountryCode:
    "Country code",

  monthlyGift:
    "Monthly gift",

  oneTimeGift:
    "One-time gift",

  includes:
    "Includes",

  fee:
    "fee",

  openingCheckout:
    "Opening checkout...",
  walletPreparing: "Preparing payment...",
  applePayPreparing: "Getting Apple Pay ready...",
  googlePayPreparing: "Getting Google Pay ready...",
  walletPreparingHint: "This may take a few seconds.",
  walletDelayedHint: "Wallet payment is taking longer than expected. You can use the card button below while it loads.",
  walletLoadFailed: "Wallet payment could not load. Please retry or use the card button below.",
  retryWallet: "Retry wallet",
  walletAmountUpdating: "Updating payment amount...",

  continueSecureCheckout:
    "Continue to secure checkout",
  continueSecurePayment: "Continue to Secure Payment",
  errorCheckoutTimeout: "Opening the payment page took too long. Please try again.",
  payWithCardOrApplePay: "Pay {amount} with Card or Apple Pay",

  paymentProcessedStripe:
    "Payment processed securely by Stripe",

  errorSelectAmount:
    "Please select or enter a donation amount.",

  errorFirstName:
    "Please enter your first name.",

  errorLastName:
    "Please enter your last name.",

  errorEmail:
    "Please enter your email address.",

  errorValidEmail:
    "Please enter a valid email address.",

  errorValidPhone:
    "Please enter a valid phone number, or leave it empty.",

  errorValidAmount:
    "Please choose a valid donation amount.",

  errorCheckout:
    "Unable to start checkout.",

  justNow:
    "Just now",

  minuteAgo: (
    count,
  ) =>
    `${count} ${
      count === 1
        ? "minute"
        : "minutes"
    } ago`,

  hourAgo: (
    count,
  ) =>
    `${count} ${
      count === 1
        ? "hour"
        : "hours"
    } ago`,

  dayAgo: (
    count,
  ) =>
    `${count} ${
      count === 1
        ? "day"
        : "days"
    } ago`,
};

const fr: UiTranslations = {
  ...en,
  pauseRecentDonations: "Mettre en pause les dons récents",
  resumeRecentDonations: "Reprendre les dons récents",

  organizationCharityStatus: "Organisme caritatif 501(c)(3) reconnu par l’IRS",
  organizedBy:
    "Organisé par",

  raised:
    "collectés",

  of:
    "sur",

  donated:
    "a fait un don de",

  donate:
    "Faire un don",

  share:
    "Partager",

  securePaymentThroughStripe:
    "Paiement sécurisé via Stripe",

  showMore:
    "Afficher plus",

  showLess:
    "Afficher moins",

  communitySupport:
    "Soutien de la communauté",

  contributions:
    "Contributions",

  contribution:
    "contribution",

  recentSupport:
    "Les derniers soutiens qui font avancer cette campagne.",

  seeAllContributions:
    "Voir toutes les contributions",

  browseLatestDonations:
    "Consultez les derniers dons faits à cette campagne.",

  closeContributions:
    "Fermer les contributions",

  sortBy:
    "Trier par",

  mostRecent:
    "Plus récent",

  highestAmount:
    "Montant le plus élevé",

  monthly:
    "Mensuel",
  oneTime: "Ponctuel",
  monthlySupporter: "soutien mensuel",
  monthlySupporters: "soutiens mensuels",
  seeAllMonthlySupporters: "Voir tous les soutiens mensuels",
  closeMonthlySupporters: "Fermer les soutiens mensuels",
  supporterGoal: "sur notre objectif de {goal} soutiens",
  joinAkramSupporters: "Aidez-nous à soutenir davantage de personnes comme Akram",
  supporterCountUnavailable: "Le nombre de soutiens est temporairement indisponible.",

  spreadTheWord:
    "Faites passer le message",

  shareThisCampaign:
    "Partager cette campagne",

  closeShareDialog:
    "Fermer le partage",

  email:
    "E-mail",

  copyLink:
    "Copier le lien",

  linkCopied:
    "Lien copié",

  scanToOpen:
    "Scannez pour ouvrir cette campagne",

  scanDescription:
    "Utilisez l'appareil photo de votre téléphone pour partager cette campagne.",

  makeYourDonation:
    "Faites votre don",

  everyGiftWorks:
    "Chaque don peut agir immédiatement.",

  closeDonationForm:
    "Fermer le formulaire de don",

  giveOnce:
    "Don unique",

  chooseYourGift:
    "Choisissez votre don",

  donationFrequency:
    "Fréquence du don",

  donationAmount:
    "Montant du don",

  recommended:
    "Recommandé",

  enterAmount:
    "Saisir un montant",

  displayNamePublicly:
    "Afficher mon nom publiquement",

  coverProcessingFees:
    "Couvrir les frais de traitement",

  addFeePrefix:
    "Ajouter",

  addFeeSuffix:
    "pour couvrir les frais de traitement",

  total:
    "Total",

  totalPerMonth:
    "Total par mois",

  continueWith:
    "Continuer avec",

  selectAmountToContinue:
    "Sélectionnez un montant pour continuer",

  changeCurrency:
    "Changer de devise",

  currencySheetTitle:
    "Choisir la devise",

  searchCurrency:
    "Rechercher une devise",

  currencyEmpty:
    "Aucune devise trouvée",

  currencyUpdateFailed:
    "Impossible de changer de devise. Veuillez réessayer.",

  useMinimumAmount:
    "Utiliser {amount}",

  securePaymentByStripe:
    "Payer par carte",

  back:
    "Retour",

  yourInformation:
    "Vos informations",

  enterDetails:
    "Saisissez vos informations pour continuer vers le paiement sécurisé.",
  optionalDonorNamesHint: "Le prénom et le nom sont facultatifs. L’adresse e-mail est obligatoire.",
  optionalFieldPlaceholder: "Facultatif",

  firstName:
    "Prénom",

  lastName:
    "Nom",

  emailAddress:
    "Adresse e-mail",

  phoneNumber:
    "Numéro de téléphone (facultatif)",

  phonePlaceholder:
    "6 12 34 56 78",

  phoneCountryCode:
    "Indicatif du pays",

  monthlyGift:
    "Don mensuel",

  oneTimeGift:
    "Don unique",

  includes:
    "Inclut",

  fee:
    "de frais",

  openingCheckout:
    "Ouverture du paiement...",
  walletPreparing: "Préparation du paiement...",
  googlePayPreparing: "Préparation de Google Pay...",
  applePayPreparing: "Préparation d’Apple Pay...",
  walletPreparingHint: "Cela peut prendre quelques secondes.",
  walletDelayedHint: "Le paiement par portefeuille prend plus de temps que prévu. Vous pouvez utiliser le bouton de paiement par carte ci-dessous.",
  walletLoadFailed: "Le paiement par portefeuille n’a pas pu se charger. Réessayez ou utilisez le bouton de paiement par carte ci-dessous.",
  retryWallet: "Réessayer le portefeuille",
  walletAmountUpdating: "Mise à jour du montant...",

  continueSecureCheckout:
    "Continuer vers le paiement sécurisé",
  continueSecurePayment: "Continuer vers le paiement sécurisé",
  errorCheckoutTimeout: "L’ouverture de la page de paiement a pris trop de temps. Veuillez réessayer.",
  payWithCardOrApplePay: "Payer {amount} par carte ou Apple Pay",

  paymentProcessedStripe:
    "Paiement traité en toute sécurité par Stripe",

  errorSelectAmount:
    "Veuillez sélectionner ou saisir un montant.",

  errorFirstName:
    "Veuillez saisir votre prénom.",

  errorLastName:
    "Veuillez saisir votre nom.",

  errorEmail:
    "Veuillez saisir votre adresse e-mail.",

  errorValidEmail:
    "Veuillez saisir une adresse e-mail valide.",

  errorValidPhone:
    "Veuillez saisir un numéro de téléphone valide ou laisser ce champ vide.",

  errorValidAmount:
    "Veuillez choisir un montant valide.",

  errorCheckout:
    "Impossible de démarrer le paiement.",

  justNow:
    "À l'instant",

  minuteAgo: (
    count,
  ) =>
    `Il y a ${count} minute${
      count > 1 ? "s" : ""
    }`,

  hourAgo: (
    count,
  ) =>
    `Il y a ${count} heure${
      count > 1 ? "s" : ""
    }`,

  dayAgo: (
    count,
  ) =>
    `Il y a ${count} jour${
      count > 1 ? "s" : ""
    }`,
};

const de: UiTranslations = {
  ...en,
  pauseRecentDonations: "Letzte Spenden pausieren",
  resumeRecentDonations: "Letzte Spenden fortsetzen",

  organizationCharityStatus: "Vom IRS anerkannte 501(c)(3)-Wohltätigkeitsorganisation",
  organizedBy:
    "Organisiert von",

  raised:
    "gesammelt",

  of:
    "von",

  donated:
    "spendete",

  donate:
    "Spenden",

  share:
    "Teilen",

  securePaymentThroughStripe:
    "Sichere Zahlung über Stripe",

  showMore:
    "Mehr anzeigen",

  showLess:
    "Weniger anzeigen",

  communitySupport:
    "Unterstützung der Gemeinschaft",

  contributions:
    "Beiträge",

  contribution:
    "Beitrag",

  recentSupport:
    "Aktuelle Unterstützung von Menschen, die diese Kampagne voranbringen.",

  seeAllContributions:
    "Alle Beiträge anzeigen",

  browseLatestDonations:
    "Sehen Sie die neuesten Spenden für diese Kampagne.",

  closeContributions:
    "Beiträge schließen",

  sortBy:
    "Sortieren nach",

  mostRecent:
    "Neueste",

  highestAmount:
    "Höchster Betrag",

  monthly:
    "Monatlich",
  oneTime: "Einmalig",
  monthlySupporter: "monatlicher Unterstützer",
  monthlySupporters: "monatliche Unterstützer",
  seeAllMonthlySupporters: "Alle monatlichen Unterstützer ansehen",
  closeMonthlySupporters: "Monatliche Unterstützer schließen",
  supporterGoal: "von unserem Ziel von {goal} Unterstützern",
  joinAkramSupporters: "Helfen Sie uns, mehr Menschen wie Akram zu unterstützen",
  supporterCountUnavailable: "Die Anzahl der Unterstützer ist vorübergehend nicht verfügbar.",

  spreadTheWord:
    "Weitersagen",

  shareThisCampaign:
    "Diese Kampagne teilen",

  closeShareDialog:
    "Teilen schließen",

  email:
    "E-Mail",

  copyLink:
    "Link kopieren",

  linkCopied:
    "Link kopiert",

  scanToOpen:
    "Scannen, um diese Kampagne zu öffnen",

  scanDescription:
    "Verwenden Sie Ihre Handykamera, um die Kampagne zu teilen.",

  makeYourDonation:
    "Ihre Spende",

  everyGiftWorks:
    "Jede Spende hilft sofort.",

  closeDonationForm:
    "Spendenformular schließen",

  giveOnce:
    "Einmalig",

  chooseYourGift:
    "Wählen Sie Ihre Spende",

  donationFrequency:
    "Spendenhäufigkeit",

  donationAmount:
    "Spendenbetrag",

  recommended:
    "Empfohlen",

  enterAmount:
    "Betrag eingeben",

  displayNamePublicly:
    "Meinen Namen öffentlich anzeigen",

  coverProcessingFees:
    "Bearbeitungsgebühren übernehmen",

  addFeePrefix:
    "Zusätzlich",

  addFeeSuffix:
    "für Bearbeitungsgebühren",

  total:
    "Gesamt",

  totalPerMonth:
    "Gesamt pro Monat",

  continueWith:
    "Weiter mit",

  selectAmountToContinue:
    "Betrag auswählen, um fortzufahren",

  changeCurrency:
    "Währung ändern",

  currencySheetTitle:
    "Währung wählen",

  searchCurrency:
    "Währung suchen",

  currencyEmpty:
    "Keine Währung gefunden",

  currencyUpdateFailed:
    "Währung konnte nicht gewechselt werden. Bitte erneut versuchen.",

  useMinimumAmount:
    "{amount} verwenden",

  securePaymentByStripe:
    "Mit Karte bezahlen",

  back:
    "Zurück",

  yourInformation:
    "Ihre Informationen",

  enterDetails:
    "Geben Sie Ihre Daten ein, um zur sicheren Zahlung fortzufahren.",
  optionalDonorNamesHint: "Vor- und Nachname sind optional. Eine E-Mail-Adresse ist erforderlich.",
  optionalFieldPlaceholder: "Optional",

  firstName:
    "Vorname",

  lastName:
    "Nachname",

  emailAddress:
    "E-Mail-Adresse",

  phoneNumber:
    "Telefonnummer (optional)",

  phonePlaceholder:
    "151 23456789",

  phoneCountryCode:
    "Ländervorwahl",

  monthlyGift:
    "Monatliche Spende",

  oneTimeGift:
    "Einmalige Spende",

  includes:
    "Enthält",

  fee:
    "Gebühr",

  openingCheckout:
    "Zahlung wird geöffnet...",
  walletPreparing: "Zahlung wird vorbereitet...",
  googlePayPreparing: "Google Pay wird vorbereitet...",
  applePayPreparing: "Apple Pay wird vorbereitet...",
  walletPreparingHint: "Dies kann einige Sekunden dauern.",
  walletDelayedHint: "Die Wallet-Zahlung dauert länger als erwartet. Sie können währenddessen unten per Karte spenden.",
  walletLoadFailed: "Die Wallet-Zahlung konnte nicht geladen werden. Versuchen Sie es erneut oder nutzen Sie unten die Kartenzahlung.",
  retryWallet: "Wallet erneut laden",
  walletAmountUpdating: "Zahlungsbetrag wird aktualisiert...",

  continueSecureCheckout:
    "Weiter zur sicheren Zahlung",
  continueSecurePayment: "Weiter zur sicheren Zahlung",
  errorCheckoutTimeout: "Das Öffnen der Zahlungsseite hat zu lange gedauert. Bitte versuchen Sie es erneut.",
  payWithCardOrApplePay: "{amount} mit Karte oder Apple Pay bezahlen",

  paymentProcessedStripe:
    "Zahlung wird sicher von Stripe verarbeitet",

  errorSelectAmount:
    "Bitte wählen Sie einen Spendenbetrag aus oder geben Sie ihn ein.",

  errorFirstName:
    "Bitte geben Sie Ihren Vornamen ein.",

  errorLastName:
    "Bitte geben Sie Ihren Nachnamen ein.",

  errorEmail:
    "Bitte geben Sie Ihre E-Mail-Adresse ein.",

  errorValidEmail:
    "Bitte geben Sie eine gültige E-Mail-Adresse ein.",

  errorValidPhone:
    "Bitte geben Sie eine gültige Telefonnummer ein oder lassen Sie das Feld leer.",

  errorValidAmount:
    "Bitte wählen Sie einen gültigen Spendenbetrag.",

  errorCheckout:
    "Zahlung konnte nicht gestartet werden.",

  justNow:
    "Gerade eben",

  minuteAgo: (
    count,
  ) =>
    `Vor ${count} Minute${
      count === 1 ? "" : "n"
    }`,

  hourAgo: (
    count,
  ) =>
    `Vor ${count} Stunde${
      count === 1 ? "" : "n"
    }`,

  dayAgo: (
    count,
  ) =>
    `Vor ${count} Tag${
      count === 1 ? "" : "en"
    }`,
};

const es: UiTranslations = {
  ...en,
  pauseRecentDonations: "Pausar las donaciones recientes",
  resumeRecentDonations: "Reanudar las donaciones recientes",

  organizationCharityStatus: "Organización benéfica 501(c)(3) reconocida por el IRS",
  organizedBy:
    "Organizado por",

  raised:
    "recaudados",

  of:
    "de",

  donated:
    "donó",

  donate:
    "Donar",

  share:
    "Compartir",

  securePaymentThroughStripe:
    "Pago seguro mediante Stripe",

  showMore:
    "Mostrar más",

  showLess:
    "Mostrar menos",

  communitySupport:
    "Apoyo de la comunidad",

  contributions:
    "Contribuciones",

  contribution:
    "contribución",

  recentSupport:
    "Apoyo reciente de personas que ayudan a impulsar esta campaña.",

  seeAllContributions:
    "Ver todas las contribuciones",

  browseLatestDonations:
    "Consulta las últimas donaciones realizadas a esta campaña.",

  closeContributions:
    "Cerrar contribuciones",

  sortBy:
    "Ordenar por",

  mostRecent:
    "Más recientes",

  highestAmount:
    "Mayor cantidad",

  monthly:
    "Mensual",
  oneTime: "Única",
  monthlySupporter: "colaborador mensual",
  monthlySupporters: "colaboradores mensuales",
  seeAllMonthlySupporters: "Ver todos los colaboradores mensuales",
  closeMonthlySupporters: "Cerrar colaboradores mensuales",
  supporterGoal: "de nuestra meta de {goal} colaboradores",
  joinAkramSupporters: "Ayúdanos a apoyar a más personas como Akram",
  supporterCountUnavailable: "El número de colaboradores no está disponible temporalmente.",

  spreadTheWord:
    "Comparte la campaña",

  shareThisCampaign:
    "Compartir esta campaña",

  closeShareDialog:
    "Cerrar compartir",

  email:
    "Correo electrónico",

  copyLink:
    "Copiar enlace",

  linkCopied:
    "Enlace copiado",

  scanToOpen:
    "Escanea para abrir esta campaña",

  scanDescription:
    "Usa la cámara de tu teléfono para compartir esta campaña.",

  makeYourDonation:
    "Haz tu donación",

  everyGiftWorks:
    "Cada donación comienza a ayudar de inmediato.",

  closeDonationForm:
    "Cerrar formulario de donación",

  giveOnce:
    "Una vez",

  chooseYourGift:
    "Elige tu donación",

  donationFrequency:
    "Frecuencia de la donación",

  donationAmount:
    "Cantidad de la donación",

  recommended:
    "Recomendado",

  enterAmount:
    "Ingresar cantidad",

  displayNamePublicly:
    "Mostrar mi nombre públicamente",

  coverProcessingFees:
    "Cubrir gastos de procesamiento",

  addFeePrefix:
    "Añadir",

  addFeeSuffix:
    "para cubrir los gastos de procesamiento",

  total:
    "Total",

  totalPerMonth:
    "Total por mes",

  continueWith:
    "Continuar con",

  selectAmountToContinue:
    "Selecciona una cantidad para continuar",

  changeCurrency:
    "Cambiar moneda",

  currencySheetTitle:
    "Elegir moneda",

  searchCurrency:
    "Buscar moneda",

  currencyEmpty:
    "No se encontró la moneda",

  currencyUpdateFailed:
    "No se pudo cambiar la moneda. Inténtalo de nuevo.",

  useMinimumAmount:
    "Usar {amount}",

  securePaymentByStripe:
    "Pagar con tarjeta",

  back:
    "Atrás",

  yourInformation:
    "Tu información",

  enterDetails:
    "Ingresa tus datos para continuar al pago seguro.",
  optionalDonorNamesHint: "El nombre y el apellido son opcionales. El correo electrónico es obligatorio.",
  optionalFieldPlaceholder: "Opcional",

  firstName:
    "Nombre",

  lastName:
    "Apellido",

  emailAddress:
    "Correo electrónico",

  phoneNumber:
    "Teléfono (opcional)",

  phonePlaceholder:
    "612 345 678",

  phoneCountryCode:
    "Código de país",

  monthlyGift:
    "Donación mensual",

  oneTimeGift:
    "Donación única",

  includes:
    "Incluye",

  fee:
    "de comisión",

  openingCheckout:
    "Abriendo pago...",
  walletPreparing: "Preparando el pago...",
  googlePayPreparing: "Preparando Google Pay...",
  applePayPreparing: "Preparando Apple Pay...",
  walletPreparingHint: "Esto puede tardar unos segundos.",
  walletDelayedHint: "El pago con la billetera está tardando más de lo esperado. Puedes usar el botón de tarjeta de abajo mientras carga.",
  walletLoadFailed: "No se pudo cargar el pago con la billetera. Inténtalo de nuevo o usa el botón de tarjeta de abajo.",
  retryWallet: "Reintentar billetera",
  walletAmountUpdating: "Actualizando el importe...",

  continueSecureCheckout:
    "Continuar al pago seguro",
  continueSecurePayment: "Continuar al pago seguro",
  errorCheckoutTimeout: "La página de pago está tardando demasiado en abrirse. Vuelve a intentarlo.",
  payWithCardOrApplePay: "Pagar {amount} con tarjeta o Apple Pay",

  paymentProcessedStripe:
    "Pago procesado de forma segura por Stripe",

  errorSelectAmount:
    "Selecciona o introduce una cantidad.",

  errorFirstName:
    "Introduce tu nombre.",

  errorLastName:
    "Introduce tu apellido.",

  errorEmail:
    "Introduce tu correo electrónico.",

  errorValidEmail:
    "Introduce un correo electrónico válido.",

  errorValidPhone:
    "Introduce un número de teléfono válido o deja el campo vacío.",

  errorValidAmount:
    "Elige una cantidad válida.",

  errorCheckout:
    "No se pudo iniciar el pago.",

  justNow:
    "Ahora mismo",

  minuteAgo: (
    count,
  ) =>
    `Hace ${count} minuto${
      count === 1 ? "" : "s"
    }`,

  hourAgo: (
    count,
  ) =>
    `Hace ${count} hora${
      count === 1 ? "" : "s"
    }`,

  dayAgo: (
    count,
  ) =>
    `Hace ${count} día${
      count === 1 ? "" : "s"
    }`,
};

const ar: UiTranslations = {
  ...en,
  pauseRecentDonations: "إيقاف عرض التبرعات الأخيرة مؤقتًا",
  resumeRecentDonations: "استئناف عرض التبرعات الأخيرة",

  organizationCharityStatus: "مؤسسة خيرية معترف بها من مصلحة الضرائب الأمريكية بموجب 501(c)(3)",
  organizedBy:
    "تنظيم",

  raised:
    "تم جمعها",

  of:
    "من أصل",

  donated:
    "تبرع بمبلغ",

  donate:
    "تبرع",

  share:
    "مشاركة",

  securePaymentThroughStripe:
    "دفع آمن عبر Stripe",

  showMore:
    "عرض المزيد",

  showLess:
    "عرض أقل",

  communitySupport:
    "دعم المجتمع",

  contributions:
    "المساهمات",

  contribution:
    "مساهمة",

  recentSupport:
    "أحدث المساهمات من الأشخاص الذين يدعمون هذه الحملة.",

  seeAllContributions:
    "عرض جميع المساهمات",

  browseLatestDonations:
    "استعرض أحدث التبرعات المقدمة لهذه الحملة.",

  closeContributions:
    "إغلاق المساهمات",

  sortBy:
    "ترتيب حسب",

  mostRecent:
    "الأحدث",

  highestAmount:
    "أعلى مبلغ",

  monthly:
    "شهري",
  oneTime: "لمرة واحدة",
  monthlySupporter: "داعم شهري",
  monthlySupporters: "داعمون شهريون",
  seeAllMonthlySupporters: "عرض جميع الداعمين الشهريين",
  closeMonthlySupporters: "إغلاق قائمة الداعمين الشهريين",
  supporterGoal: "من هدفنا البالغ {goal} داعم",
  joinAkramSupporters: "انضم إلينا لمساعدة المزيد من الأشخاص مثل أكرم",
  supporterCountUnavailable: "عدد الداعمين غير متاح مؤقتًا.",

  spreadTheWord:
    "انشر الخبر",

  shareThisCampaign:
    "شارك هذه الحملة",

  closeShareDialog:
    "إغلاق نافذة المشاركة",

  email:
    "البريد الإلكتروني",

  copyLink:
    "نسخ الرابط",

  linkCopied:
    "تم نسخ الرابط",

  scanToOpen:
    "امسح الرمز لفتح هذه الحملة",

  scanDescription:
    "استخدم كاميرا هاتفك لمشاركة هذه الحملة.",

  makeYourDonation:
    "قدم تبرعك",

  everyGiftWorks:
    "كل تبرع يبدأ في إحداث أثر فورًا.",

  closeDonationForm:
    "إغلاق نموذج التبرع",

  giveOnce:
    "تبرع مرة واحدة",

  chooseYourGift:
    "اختر مبلغ التبرع",

  donationFrequency:
    "تكرار التبرع",

  donationAmount:
    "مبلغ التبرع",

  recommended:
    "موصى به",

  enterAmount:
    "أدخل المبلغ",

  displayNamePublicly:
    "إظهار اسمي علنًا",

  coverProcessingFees:
    "تغطية رسوم المعالجة",

  addFeePrefix:
    "أضف",

  addFeeSuffix:
    "لتغطية رسوم المعالجة",

  total:
    "الإجمالي",

  totalPerMonth:
    "الإجمالي شهريًا",

  continueWith:
    "متابعة بمبلغ",

  selectAmountToContinue:
    "اختر مبلغًا للمتابعة",

  changeCurrency:
    "تغيير العملة",

  currencySheetTitle:
    "اختر العملة",

  searchCurrency:
    "ابحث عن عملة",

  currencyEmpty:
    "لا توجد عملة مطابقة",

  currencyUpdateFailed:
    "تعذّر تغيير العملة. يرجى إعادة المحاولة.",

  useMinimumAmount:
    "استخدم {amount}",

  securePaymentByStripe:
    "الدفع بالبطاقة",

  back:
    "رجوع",

  yourInformation:
    "معلوماتك",

  enterDetails:
    "أدخل بياناتك للمتابعة إلى الدفع الآمن.",
  optionalDonorNamesHint: "الاسم الأول واسم العائلة اختياريان. البريد الإلكتروني مطلوب.",
  optionalFieldPlaceholder: "اختياري",

  firstName:
    "الاسم الأول",

  lastName:
    "اسم العائلة",

  emailAddress:
    "البريد الإلكتروني",

  phoneNumber:
    "رقم الهاتف (اختياري)",

  phonePlaceholder:
    "50 123 4567",

  phoneCountryCode:
    "رمز الدولة",

  monthlyGift:
    "تبرع شهري",

  oneTimeGift:
    "تبرع لمرة واحدة",

  includes:
    "يشمل",

  fee:
    "رسوم",

  openingCheckout:
    "جارٍ فتح صفحة الدفع...",
  walletPreparing: "جارٍ تجهيز الدفع...",
  googlePayPreparing: "جارٍ تجهيز Google Pay...",
  applePayPreparing: "جارٍ تجهيز Apple Pay...",
  walletPreparingHint: "قد يستغرق ذلك بضع ثوانٍ.",
  walletDelayedHint: "يستغرق تحميل الدفع بالمحفظة وقتًا أطول من المتوقع. يمكنك استخدام زر الدفع بالبطاقة أدناه أثناء الانتظار.",
  walletLoadFailed: "تعذر تحميل الدفع بالمحفظة. أعد المحاولة أو استخدم زر الدفع بالبطاقة أدناه.",
  retryWallet: "إعادة تحميل المحفظة",
  walletAmountUpdating: "جارٍ تحديث مبلغ الدفع...",

  continueSecureCheckout:
    "المتابعة إلى الدفع الآمن",
  continueSecurePayment: "المتابعة إلى الدفع الآمن",
  errorCheckoutTimeout: "استغرق فتح صفحة الدفع وقتًا طويلًا. يُرجى المحاولة مجددًا.",
  payWithCardOrApplePay: "ادفع {amount} بالبطاقة أو Apple Pay",

  paymentProcessedStripe:
    "تتم معالجة الدفع بأمان عبر Stripe",

  errorSelectAmount:
    "يرجى اختيار مبلغ التبرع أو إدخاله.",

  errorFirstName:
    "يرجى إدخال الاسم الأول.",

  errorLastName:
    "يرجى إدخال اسم العائلة.",

  errorEmail:
    "يرجى إدخال البريد الإلكتروني.",

  errorValidEmail:
    "يرجى إدخال بريد إلكتروني صالح.",

  errorValidPhone:
    "يرجى إدخال رقم هاتف صالح أو ترك الحقل فارغًا.",

  errorValidAmount:
    "يرجى اختيار مبلغ تبرع صالح.",

  errorCheckout:
    "تعذر بدء عملية الدفع.",

  justNow:
    "الآن",

  minuteAgo: (
    count,
  ) =>
    `منذ ${count} دقيقة`,

  hourAgo: (
    count,
  ) =>
    `منذ ${count} ساعة`,

  dayAgo: (
    count,
  ) =>
    `منذ ${count} يوم`,
};

export const uiTranslations:
  Record<
    Locale,
    UiTranslations
  > = {
  en,
  fr,
  de,
  es,
  ar,
};

export function getUiTranslations(
  locale: Locale,
) {
  return (
    uiTranslations[
      locale
    ] ?? en
  );
}

export function translateRelativeTime(
  value: string,
  locale: Locale,
) {
  const t =
    getUiTranslations(
      locale,
    );

  const normalized =
    value
      .trim()
      .toLowerCase();

  if (
    normalized ===
    "just now"
  ) {
    return t.justNow;
  }

  const match =
    normalized.match(
      /^(\d+)\s+(minute|minutes|hour|hours|day|days)\s+ago$/,
    );

  if (!match) {
    return value;
  }

  const count =
    Number(
      match[1],
    );

  const unit =
    match[2];

  if (
    unit.startsWith(
      "minute",
    )
  ) {
    return t.minuteAgo(
      count,
    );
  }

  if (
    unit.startsWith(
      "hour",
    )
  ) {
    return t.hourAgo(
      count,
    );
  }

  return t.dayAgo(
    count,
  );
}
