import { emptyData, onDay, shiftMonth, today, type Data } from "./model";
export function demoData(): Data {
  const d = emptyData(),
    month = today().slice(0, 7);
  d.clients = [
    {
      id: "demo-c1",
      name: "Cliente exemplo · Estúdio",
      service: "Marketing integrado",
      monthlyFee: 350000,
      dueDay: 10,
      startDate: shiftMonth(month, -5) + "-01",
      active: true,
    },
    {
      id: "demo-c2",
      name: "Cliente exemplo · Restaurante",
      service: "Social media & audiovisual",
      monthlyFee: 240000,
      dueDay: 20,
      startDate: month + "-01",
      active: true,
    },
    {
      id: "demo-c3",
      name: "Cliente exemplo · Clínica",
      service: "Conteúdo & estratégia",
      monthlyFee: 180000,
      dueDay: 25,
      startDate: month + "-01",
      active: true,
    },
  ];
  d.subscriptions = [
    {
      id: "demo-s1",
      name: "Suíte criativa · exemplo",
      amount: 29900,
      frequency: "monthly",
      renewalDate: shiftMonth(month, -5) + "-18",
      category: "Software",
      active: true,
    },
    {
      id: "demo-s2",
      name: "Hospedagem · exemplo",
      amount: 9900,
      frequency: "monthly",
      renewalDate: month + "-22",
      category: "Software",
      active: true,
    },
    {
      id: "demo-s3",
      name: "Banco de mídia · exemplo",
      amount: 120000,
      frequency: "yearly",
      renewalDate: month + "-28",
      category: "Software",
      active: true,
    },
  ];
  d.team = [
    {
      id: "demo-t1",
      name: "Pessoa exemplo · Marina",
      role: "Design & direção de arte",
      type: "Freelancer",
      amount: 180000,
      dueDay: 15,
      startDate: month + "-01",
      active: true,
    },
    {
      id: "demo-t2",
      name: "Pessoa exemplo · Lucas",
      role: "Audiovisual",
      type: "Funcionário",
      amount: 220000,
      dueDay: 5,
      startDate: month + "-01",
      active: true,
    },
  ];
  for (let i = 5; i >= 0; i--) {
    const m = shiftMonth(month, -i);
    d.entries.push({
      id: "demo-income-" + i,
      title: "Projeto exemplo · " + (6 - i),
      type: "income",
      amount: 650000 + (5 - i) * 85000,
      dueDate: onDay(m, 7),
      paidDate: onDay(m, 7),
      category: "Projetos",
    });
    d.entries.push({
      id: "demo-expense-" + i,
      title: "Custos exemplo · " + (6 - i),
      type: "expense",
      amount: 350000 + (5 - i) * 45000,
      dueDate: onDay(m, 8),
      paidDate: onDay(m, 8),
      category: i % 2 ? "Produção" : "Equipe",
    });
  }
  d.tasks = [
    {
      id: "demo-q1",
      title: "Planejar captação da campanha",
      clientId: "demo-c2",
      assigneeId: "demo-t2",
      dueDate: onDay(month, 20),
      status: "todo",
    },
    {
      id: "demo-q2",
      title: "Editar conteúdos do mês",
      clientId: "demo-c1",
      assigneeId: "demo-t1",
      dueDate: onDay(month, 18),
      status: "doing",
    },
    {
      id: "demo-q3",
      title: "Entregar identidade da campanha",
      clientId: "demo-c3",
      dueDate: onDay(month, 12),
      status: "done",
    },
  ];
  return d;
}
