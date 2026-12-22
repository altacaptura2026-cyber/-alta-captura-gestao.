// Padrão inicial da Prospecção da Alta Captura (definido pelo dono em 22/12/2026).
// Vale enquanto a biblioteca / o texto "Sobre a agência" ainda não foram salvos; depois de salvos, vale o que o dono gravou.
// Quando o sistema atender outras agências, este padrão passa a ser por agência.
import type { Opening } from "./prospecting";

const HELLO = "Oi, {nome}, tudo bem? Petherson, sócio da Alta Captura. Falo de dono para dono: ";
const CLOSE = " Consigo passar aí ainda esta semana. Fica melhor pela manhã ou à tarde?";
export const DEFAULT_OPENINGS: Opening[] = [
  {
    id: "dono-para-dono",
    title: "De dono para dono (principal)",
    text: HELLO + "o negócio de vocês é melhor do que o Instagram mostra, e isso custa cliente todo mês. A gente constrói presença digital com equipamentos profissionais, e resolver isso é o que a minha equipe faz. Quinze minutos aí e eu te mostro exatamente o que mudaria." + CLOSE,
  },
  {
    id: "o-concorrente",
    title: "O concorrente",
    text: HELLO + "tem concorrente de vocês que não entrega metade, mas aparece o dobro, e é para ele que o cliente novo está indo. A gente constrói presença digital com equipamentos profissionais, para vocês aparecerem do tamanho que são. Quinze minutos aí e eu te mostro como." + CLOSE,
  },
  {
    id: "o-tempo",
    title: "O tempo",
    text: HELLO + "você não tem tempo de gravar e postar, e nem deveria ter, seu trabalho é tocar o negócio. O nosso é construir a presença digital dele, com equipe e equipamentos profissionais. Quinze minutos aí e eu te mostro como funciona." + CLOSE,
  },
  {
    id: "o-espaco",
    title: "O espaço",
    text: HELLO + "vocês investiram no espaço e ele quase não aparece para quem ainda não foi aí. A gente constrói presença digital com equipamentos profissionais: drone, câmera e equipe própria. Quinze minutos aí e eu te mostro o que sairia." + CLOSE,
  },
];

/** Tom e regras que a IA segue nas sugestões (texto inicial do campo "Sobre a agência e como você fala"). */
export const DEFAULT_ABOUT = [
  "- Eu falo como sócio da Alta Captura, de dono para dono, direto e seguro, sem pedir licença.",
  '- A frase da agência é "a gente constrói presença digital com equipamentos profissionais".',
  "- O que se vende é presença digital com audiovisual: vídeo, foto e drone. Automação e sistemas só entram depois, para quem já é cliente.",
  "- Toda resposta leva para o mesmo lugar: uma visita de quinze minutos ainda nesta semana, oferecendo manhã ou tarde.",
  "- Se o cliente perguntar preço: depende do que for gravado, por isso eu vejo o espaço antes e ele sai da visita com o valor fechado.",
  "- Se disser que já tem quem faz: elogiar e pedir para mandar um vídeo nosso para ele comparar.",
  "- Se não responder em três dias: um retorno curto, deixando ele à vontade para dizer não.",
  "- Nunca citar cliente pelo nome e nunca prometer resultado em dinheiro.",
].join("\n");
