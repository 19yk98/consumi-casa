# Consumi Casa

Una web app personale per salvare le letture del misuratore elettrico e confrontare i consumi nel tempo.

## Cosa fa già

- Accesso privato senza password: un link personale inviato via email.
- Dati sincronizzati online tramite Supabase.
- Registrazione di lavatrice, asciugatrice, climatizzatore, ventilatore, TV, Wi-Fi e frigorifero.
- Misurazioni della durata di minuti, ore oppure giorni.
- Per lavatrice e asciugatrice: programma, carico pieno/mezzo carico e più funzioni extra.
- Modifica, eliminazione e storico delle letture.
- Calcolo del consumo orario: confronta correttamente letture di durata diversa.

## Collegarla al tuo archivio online

1. Crea un account gratuito su [Supabase](https://supabase.com) e avvia un nuovo progetto.
2. Nel menu di sinistra scegli **SQL Editor**, crea una nuova query, incolla tutto il contenuto di `supabase-schema.sql` ed eseguila.
3. Apri **Project Settings**, poi **API Keys**. Copia `Project URL` e la **Publishable key**. Non usare mai la “Secret key”.
4. Copia `config.example.js` e rinominalo in `config.js`.
5. Inserisci i due valori in `config.js`, salva e aggiorna l'app.
6. Al primo accesso inserisci la tua email: Supabase invierà un link personale per entrare. Non devi creare una password.

La `Publishable key` è una chiave pubblica: la protezione dei dati è garantita dalle regole presenti in `supabase-schema.sql`, che separano i dati utente per utente.

## Pubblicazione online

Questi file sono una web app statica: puoi pubblicarli gratuitamente su servizi come Netlify o Vercel. Prima di pubblicarla, verifica che `config.js` contenga l'URL e la chiave del tuo progetto Supabase. In Supabase, in **Authentication → URL Configuration**, inserisci l'indirizzo pubblico dell'app come **Site URL** e fra gli indirizzi consentiti per il reindirizzamento. Serve affinché il link ricevuto via email riporti correttamente nell'app.
