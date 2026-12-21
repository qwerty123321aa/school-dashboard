const words = [
  'Нихао',
  'Хеллоу',
  'Бонжур',
  'Чао',
  'Хола',
  'Алоха',
  'Намасте',
  'Шалом',
  'Гутен таг',
  'Мерхаба',
  'Салам',
  'Привет',
];

export function nextGreeting(previous = {}, random = Math.random) {
  let bag = Array.isArray(previous?.bag) ? [...new Set(previous.bag.filter((w) => words.includes(w)))] : [];
  if (!bag.length) {
    bag = [...words];
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    if (bag.at(-1) === previous?.last) [bag[0], bag[bag.length - 1]] = [bag.at(-1), bag[0]];
  }
  return { last: bag.pop(), bag };
}

export function visitGreetings(profile) {
  const key = 'school.greetings.' + profile;
  let state;
  function advance() {
    try {
      state = JSON.parse(localStorage.getItem(key)) || state;
    } catch {}
    state = nextGreeting(state);
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {}
  }
  advance();
  return {
    advance,
    text(name) {
      return state.last + (name && name !== 'Мой профиль' ? ', ' + name : '') + '!';
    },
  };
}
