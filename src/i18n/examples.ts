// The explanations of the example circuits, in both languages. Every formula has a visual form in ket notation and a
// spoken form for screen readers. Basis states are written |q(n−1) … q1 q0⟩ (qubit 0 last), as everywhere in the app.

import type { ExampleId } from '../circuit/types';
import type { Language } from './format';

export interface Formula {
  visual: string;
  spoken: string;
}

export interface ExampleStep {
  text: string;
  formula?: Formula;
}

export interface ExampleText {
  title: string;
  summary: string;
  steps: ExampleStep[];
  takeaway: string;
}

const en: Record<ExampleId, ExampleText> = {
  bell: {
    title: 'Bell state',
    summary: 'Two qubits that always give the same measurement result: the simplest example of entanglement.',
    steps: [
      {
        text: 'Both qubits start in |0⟩. Basis states are written |q1 q0⟩, so the circuit starts in',
        formula: { visual: '|ψ₀⟩ = |00⟩', spoken: 'psi zero equals ket zero zero' },
      },
      {
        text: 'The Hadamard gate on q0 puts it in an equal superposition of 0 and 1:',
        formula: {
          visual: '|ψ₁⟩ = (|00⟩ + |01⟩) / √2',
          spoken: 'psi one equals ket zero zero plus ket zero one, divided by the square root of two',
        },
      },
      {
        text: 'The CNOT flips q1 when q0 is 1, so the term |01⟩ becomes |11⟩:',
        formula: {
          visual: '|ψ₂⟩ = (|00⟩ + |11⟩) / √2',
          spoken: 'psi two equals ket zero zero plus ket one one, divided by the square root of two',
        },
      },
      {
        text: 'Both amplitudes are 1/√2, and a probability is the square of the magnitude of an amplitude:',
        formula: {
          visual: 'P(00) = P(11) = |1/√2|² = 1/2,  P(01) = P(10) = 0',
          spoken: 'the probabilities of zero zero and one one are one half each; zero one and one zero have probability zero',
        },
      },
    ],
    takeaway:
      'Measured alone, each qubit is a fair coin, yet the two results always agree. No separate state of each qubit can explain this correlation: the qubits are entangled. With 1,000 shots, expect about 500 of each outcome and never 01 or 10.',
  },
  ghz: {
    title: 'GHZ state',
    summary: 'Three entangled qubits that are measured either all 0 or all 1.',
    steps: [
      {
        text: 'The Hadamard gate on q0 makes a superposition (basis states written |q2 q1 q0⟩):',
        formula: {
          visual: '(|000⟩ + |001⟩) / √2',
          spoken: 'ket zero zero zero plus ket zero zero one, divided by the square root of two',
        },
      },
      {
        text: 'CNOT from q0 to q1 flips q1 in the term where q0 is 1:',
        formula: {
          visual: '(|000⟩ + |011⟩) / √2',
          spoken: 'ket zero zero zero plus ket zero one one, divided by the square root of two',
        },
      },
      {
        text: 'CNOT from q1 to q2 does the same for q2:',
        formula: {
          visual: '|GHZ⟩ = (|000⟩ + |111⟩) / √2',
          spoken: 'GHZ equals ket zero zero zero plus ket one one one, divided by the square root of two',
        },
      },
      {
        text: 'Only two outcomes are possible:',
        formula: {
          visual: 'P(000) = P(111) = 1/2',
          spoken: 'the probabilities of zero zero zero and one one one are one half each',
        },
      },
    ],
    takeaway:
      'The CNOTs do not copy a quantum state (that is impossible); they entangle the qubits so that measuring any one of them decides the others. The same pattern of one Hadamard and a chain of CNOTs entangles any number of qubits.',
  },
  hh: {
    title: 'Interference: H·H = I',
    summary: 'Two Hadamard gates cancel each other: interference brings the qubit back to |0⟩.',
    steps: [
      {
        text: 'The first Hadamard makes an equal superposition:',
        formula: {
          visual: 'H|0⟩ = (|0⟩ + |1⟩) / √2 = |+⟩',
          spoken: 'H applied to ket zero equals ket zero plus ket one, divided by the square root of two, which is ket plus',
        },
      },
      {
        text: 'The second Hadamard acts on each term. Since H|1⟩ = (|0⟩ − |1⟩) / √2,',
        formula: {
          visual: 'H|+⟩ = ½(|0⟩ + |1⟩) + ½(|0⟩ − |1⟩)',
          spoken: 'H applied to ket plus equals one half of ket zero plus ket one, plus one half of ket zero minus ket one',
        },
      },
      {
        text: 'The two |1⟩ terms have opposite signs and cancel (destructive interference), and the |0⟩ terms add up (constructive interference):',
        formula: { visual: 'H|+⟩ = |0⟩', spoken: 'H applied to ket plus equals ket zero' },
      },
      {
        text: 'As matrices, H is its own inverse:',
        formula: {
          visual: 'H·H = ½ [[1, 1], [1, −1]] · [[1, 1], [1, −1]] = [[1, 0], [0, 1]] = I',
          spoken: 'H times H equals one half times the matrix one, one; one, minus one, squared, which is the identity matrix',
        },
      },
    ],
    takeaway:
      'After the first H, a measurement would give 0 or 1 with probability 1/2 each, yet after the second H it always gives 0. Amplitudes, which can be negative, are added before they are squared into probabilities: that is interference.',
  },
  hzh: {
    title: 'Interference: H·Z·H = X',
    summary: 'A phase flip between two Hadamard gates becomes a bit flip.',
    steps: [
      {
        text: 'The first Hadamard gives |+⟩:',
        formula: {
          visual: 'H|0⟩ = (|0⟩ + |1⟩) / √2 = |+⟩',
          spoken: 'H applied to ket zero equals ket zero plus ket one, divided by the square root of two, which is ket plus',
        },
      },
      {
        text: 'Z flips the sign of |1⟩. The probabilities stay 1/2 and 1/2; only the phase of |1⟩ changes, by 180°:',
        formula: {
          visual: 'Z|+⟩ = (|0⟩ − |1⟩) / √2 = |−⟩',
          spoken: 'Z applied to ket plus equals ket zero minus ket one, divided by the square root of two, which is ket minus',
        },
      },
      {
        text: 'Now the |0⟩ terms cancel and the |1⟩ terms add up:',
        formula: {
          visual: 'H|−⟩ = ½(|0⟩ + |1⟩) − ½(|0⟩ − |1⟩) = |1⟩',
          spoken: 'H applied to ket minus equals one half of ket zero plus ket one, minus one half of ket zero minus ket one, which is ket one',
        },
      },
      {
        text: 'As matrices:',
        formula: {
          visual: 'H·Z·H = [[0, 1], [1, 0]] = X',
          spoken: 'H times Z times H equals the matrix zero, one; one, zero, which is X',
        },
      },
    ],
    takeaway:
      'Z alone never changes what a measurement shows, but between two Hadamards it decides the result: the measurement gives 1 every time. Compare with the H·H example, where the result is always 0. A phase is invisible until interference turns it into a probability.',
  },
  order: {
    title: 'Qubit order',
    summary: 'Which digit of a basis state is which qubit? Qubit 0 is the rightmost digit.',
    steps: [
      {
        text: 'X flips q0 from 0 to 1. With basis states written |q2 q1 q0⟩:',
        formula: {
          visual: 'X₀|000⟩ = |001⟩',
          spoken: 'X on qubit zero applied to ket zero zero zero equals ket zero zero one',
        },
      },
      {
        text: 'Read as a binary number, the label is the index of the basis state: bit j is qubit j.',
        formula: {
          visual: '|001⟩ → index 1,  |100⟩ → index 4',
          spoken: 'ket zero zero one is index one, and ket one zero zero is index four',
        },
      },
      {
        text: 'Move the X to q2 and the result is |100⟩, the basis state with index 4.',
      },
    ],
    takeaway:
      'This little-endian order is the convention of Qiskit, so results can be compared with it directly. Some books and tools write qubit 0 first: their |001⟩ is this application’s |100⟩.',
  },
};

const fi: Record<ExampleId, ExampleText> = {
  bell: {
    title: 'Bellin tila',
    summary: 'Kaksi kubittia, jotka antavat mitattaessa aina saman tuloksen: lomittumisen yksinkertaisin esimerkki.',
    steps: [
      {
        text: 'Molemmat kubitit ovat aluksi tilassa |0⟩. Kantatilat kirjoitetaan |q1 q0⟩, joten piiri alkaa tilasta',
        formula: { visual: '|ψ₀⟩ = |00⟩', spoken: 'psii nolla on ket nolla nolla' },
      },
      {
        text: 'Hadamard-portti kubitilla q0 vie sen 0:n ja 1:n tasaiseen superpositioon:',
        formula: {
          visual: '|ψ₁⟩ = (|00⟩ + |01⟩) / √2',
          spoken: 'psii yksi on ket nolla nolla plus ket nolla yksi, jaettuna neliöjuurella kahdesta',
        },
      },
      {
        text: 'CNOT kääntää kubitin q1, kun q0 on 1, joten termistä |01⟩ tulee |11⟩:',
        formula: {
          visual: '|ψ₂⟩ = (|00⟩ + |11⟩) / √2',
          spoken: 'psii kaksi on ket nolla nolla plus ket yksi yksi, jaettuna neliöjuurella kahdesta',
        },
      },
      {
        text: 'Kumpikin amplitudi on 1/√2, ja todennäköisyys on amplitudin itseisarvon neliö:',
        formula: {
          visual: 'P(00) = P(11) = |1/√2|² = 1/2,  P(01) = P(10) = 0',
          spoken: 'tulosten nolla nolla ja yksi yksi todennäköisyys on kummankin puoli; tulosten nolla yksi ja yksi nolla todennäköisyys on nolla',
        },
      },
    ],
    takeaway:
      'Yksinään mitattuna kumpikin kubitti on kuin reilu kolikko, mutta tulokset ovat aina samat. Kummankaan kubitin oma, erillinen tila ei selitä tätä riippuvuutta: kubitit ovat lomittuneet. 1 000 toistolla kumpaakin tulosta tulee noin 500 kertaa, eikä tuloksia 01 tai 10 tule koskaan.',
  },
  ghz: {
    title: 'GHZ-tila',
    summary: 'Kolme lomittunutta kubittia, jotka mitataan joko kaikki nollina tai kaikki ykkösinä.',
    steps: [
      {
        text: 'Hadamard-portti kubitilla q0 tekee superposition (kantatilat kirjoitetaan |q2 q1 q0⟩):',
        formula: {
          visual: '(|000⟩ + |001⟩) / √2',
          spoken: 'ket nolla nolla nolla plus ket nolla nolla yksi, jaettuna neliöjuurella kahdesta',
        },
      },
      {
        text: 'CNOT kubitilta q0 kubitille q1 kääntää kubitin q1 siinä termissä, jossa q0 on 1:',
        formula: {
          visual: '(|000⟩ + |011⟩) / √2',
          spoken: 'ket nolla nolla nolla plus ket nolla yksi yksi, jaettuna neliöjuurella kahdesta',
        },
      },
      {
        text: 'CNOT kubitilta q1 kubitille q2 tekee saman kubitille q2:',
        formula: {
          visual: '|GHZ⟩ = (|000⟩ + |111⟩) / √2',
          spoken: 'GHZ on ket nolla nolla nolla plus ket yksi yksi yksi, jaettuna neliöjuurella kahdesta',
        },
      },
      {
        text: 'Mahdollisia tuloksia on vain kaksi:',
        formula: {
          visual: 'P(000) = P(111) = 1/2',
          spoken: 'tulosten nolla nolla nolla ja yksi yksi yksi todennäköisyys on kummankin puoli',
        },
      },
    ],
    takeaway:
      'CNOT-portit eivät kopioi kvanttitilaa (se on mahdotonta); ne lomittavat kubitit niin, että minkä tahansa niistä mittaaminen ratkaisee muidenkin tuloksen. Sama rakenne, yksi Hadamard ja ketju CNOT-portteja, lomittaa minkä tahansa määrän kubitteja.',
  },
  hh: {
    title: 'Interferenssi: H·H = I',
    summary: 'Kaksi Hadamard-porttia kumoaa toisensa: interferenssi palauttaa kubitin tilaan |0⟩.',
    steps: [
      {
        text: 'Ensimmäinen Hadamard tekee tasaisen superposition:',
        formula: {
          visual: 'H|0⟩ = (|0⟩ + |1⟩) / √2 = |+⟩',
          spoken: 'H sovellettuna kettiin nolla on ket nolla plus ket yksi, jaettuna neliöjuurella kahdesta, eli ket plus',
        },
      },
      {
        text: 'Toinen Hadamard vaikuttaa kumpaankin termiin. Koska H|1⟩ = (|0⟩ − |1⟩) / √2,',
        formula: {
          visual: 'H|+⟩ = ½(|0⟩ + |1⟩) + ½(|0⟩ − |1⟩)',
          spoken: 'H sovellettuna kettiin plus on puolet ket nolla plus ket yksi, plus puolet ket nolla miinus ket yksi',
        },
      },
      {
        text: 'Kahdella |1⟩-termillä on vastakkaiset etumerkit, joten ne kumoavat toisensa (destruktiivinen interferenssi), ja |0⟩-termit summautuvat (konstruktiivinen interferenssi):',
        formula: { visual: 'H|+⟩ = |0⟩', spoken: 'H sovellettuna kettiin plus on ket nolla' },
      },
      {
        text: 'Matriiseina H on oma käänteismatriisinsa:',
        formula: {
          visual: 'H·H = ½ [[1, 1], [1, −1]] · [[1, 1], [1, −1]] = [[1, 0], [0, 1]] = I',
          spoken: 'H kertaa H on puolet matriisin yksi, yksi; yksi, miinus yksi neliöstä, eli yksikkömatriisi',
        },
      },
    ],
    takeaway:
      'Ensimmäisen H:n jälkeen mittaus antaisi tuloksen 0 tai 1 kumpikin todennäköisyydellä 1/2, mutta toisen H:n jälkeen tulos on aina 0. Amplitudit, jotka voivat olla negatiivisia, lasketaan yhteen ennen kuin ne korotetaan toiseen todennäköisyyksiksi: tämä on interferenssiä.',
  },
  hzh: {
    title: 'Interferenssi: H·Z·H = X',
    summary: 'Kahden Hadamard-portin välissä oleva vaiheen käännös muuttuu bitin käännökseksi.',
    steps: [
      {
        text: 'Ensimmäinen Hadamard antaa tilan |+⟩:',
        formula: {
          visual: 'H|0⟩ = (|0⟩ + |1⟩) / √2 = |+⟩',
          spoken: 'H sovellettuna kettiin nolla on ket nolla plus ket yksi, jaettuna neliöjuurella kahdesta, eli ket plus',
        },
      },
      {
        text: 'Z vaihtaa |1⟩:n etumerkin. Todennäköisyydet pysyvät 1/2 ja 1/2; vain |1⟩:n vaihe muuttuu 180°:',
        formula: {
          visual: 'Z|+⟩ = (|0⟩ − |1⟩) / √2 = |−⟩',
          spoken: 'Z sovellettuna kettiin plus on ket nolla miinus ket yksi, jaettuna neliöjuurella kahdesta, eli ket miinus',
        },
      },
      {
        text: 'Nyt |0⟩-termit kumoavat toisensa ja |1⟩-termit summautuvat:',
        formula: {
          visual: 'H|−⟩ = ½(|0⟩ + |1⟩) − ½(|0⟩ − |1⟩) = |1⟩',
          spoken: 'H sovellettuna kettiin miinus on puolet ket nolla plus ket yksi, miinus puolet ket nolla miinus ket yksi, eli ket yksi',
        },
      },
      {
        text: 'Matriiseina:',
        formula: {
          visual: 'H·Z·H = [[0, 1], [1, 0]] = X',
          spoken: 'H kertaa Z kertaa H on matriisi nolla, yksi; yksi, nolla, eli X',
        },
      },
    ],
    takeaway:
      'Z yksinään ei koskaan muuta mittauksen tulosta, mutta kahden Hadamardin välissä se ratkaisee sen: mittaus antaa joka kerta tuloksen 1. Vertaa H·H-esimerkkiin, jossa tulos on aina 0. Vaihe on näkymätön, kunnes interferenssi muuttaa sen todennäköisyydeksi.',
  },
  order: {
    title: 'Kubittien järjestys',
    summary: 'Mikä kantatilan numero on mikäkin kubitti? Kubitti 0 on oikeanpuoleisin numero.',
    steps: [
      {
        text: 'X kääntää kubitin q0 arvosta 0 arvoon 1. Kun kantatilat kirjoitetaan |q2 q1 q0⟩:',
        formula: {
          visual: 'X₀|000⟩ = |001⟩',
          spoken: 'X kubitilla nolla sovellettuna kettiin nolla nolla nolla on ket nolla nolla yksi',
        },
      },
      {
        text: 'Binäärilukuna luettuna merkintä on kantatilan indeksi: bitti j on kubitti j.',
        formula: {
          visual: '|001⟩ → indeksi 1,  |100⟩ → indeksi 4',
          spoken: 'ket nolla nolla yksi on indeksi yksi, ja ket yksi nolla nolla on indeksi neljä',
        },
      },
      {
        text: 'Siirrä X kubitille q2, niin tulos on |100⟩, kantatila, jonka indeksi on 4.',
      },
    ],
    takeaway:
      'Tämä little-endian-järjestys on Qiskitin käytäntö, joten tuloksia voi verrata siihen suoraan. Jotkin kirjat ja työkalut kirjoittavat kubitin 0 ensimmäiseksi: niiden |001⟩ on tämän sovelluksen |100⟩.',
  },
};

export const EXAMPLE_TEXTS: Record<Language, Record<ExampleId, ExampleText>> = { en, fi };
