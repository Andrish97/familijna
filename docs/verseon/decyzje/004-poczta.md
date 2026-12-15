# ADR-004 · Jeden nadawca poczty transakcyjnej

**Źródło** — właściciel wybrał ZeptoMail i dopuszcza przygotowanie systemu przed weryfikacją domeny. Uzupełnienie §27.1.

**Decyzja.** VerseOn wysyła pocztę transakcyjną przez ZeptoMail. Usuwamy pozostałe ścieżki wysyłki po sprawdzeniu zależności. Zachowujemy kolejkę i kontrolowane ponawianie. Odbiór wiadomości wymaga osobnego ustalenia.

**Dlaczego.** Przejście na jednego dostawcę upraszcza konfigurację domeny i pozwala jednoznacznie ustalić, dokąd trafiają wiadomości.

**Skutki.** Do czasu potwierdzenia nadawcy rejestracja i wysyłka produkcyjna pozostają zamknięte także po stronie serwera. Testy korzystają z lokalnego odbiornika. Zachowanie bieżącego konta i tokenu zależy od zgody dostawcy.

**Kontrola.** VO-004 w [etapie 0](../etapy/00-przejscie.md). Na adresie kontrolowanym przez właściciela sprawdzić dostarczenie, domenę odnośnika, potwierdzenie i reset hasła. Zasymulować awarię dostawcy w testach. Kolejka nie może wysłać kopii inną drogą.
