/**
 * Short Bible verses for children, from the King James Version (public
 * domain), one a day on the front page.
 */
export interface Verse {
  text: string
  ref: string
}

export const VERSES: Verse[] = [
  { text: 'I can do all things through Christ which strengtheneth me.', ref: 'Philippians 4:13' },
  { text: 'This is the day which the LORD hath made; we will rejoice and be glad in it.', ref: 'Psalm 118:24' },
  { text: 'Trust in the LORD with all thine heart; and lean not unto thine own understanding.', ref: 'Proverbs 3:5' },
  { text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.', ref: 'John 3:16' },
  { text: 'Thy word is a lamp unto my feet, and a light unto my path.', ref: 'Psalm 119:105' },
  { text: 'Be strong and of a good courage; be not afraid, neither be thou dismayed: for the LORD thy God is with thee whithersoever thou goest.', ref: 'Joshua 1:9' },
  { text: 'Suffer little children, and forbid them not, to come unto me: for of such is the kingdom of heaven.', ref: 'Matthew 19:14' },
  { text: 'We love him, because he first loved us.', ref: '1 John 4:19' },
  { text: 'O give thanks unto the LORD; for he is good: for his mercy endureth for ever.', ref: 'Psalm 136:1' },
  { text: 'And be ye kind one to another, tenderhearted, forgiving one another, even as God for Christ’s sake hath forgiven you.', ref: 'Ephesians 4:32' },
  { text: 'What time I am afraid, I will trust in thee.', ref: 'Psalm 56:3' },
  { text: 'And whatsoever ye do, do it heartily, as to the Lord, and not unto men.', ref: 'Colossians 3:23' },
  { text: 'A merry heart doeth good like a medicine.', ref: 'Proverbs 17:22' },
  { text: 'God is our refuge and strength, a very present help in trouble.', ref: 'Psalm 46:1' },
]

/** The same verse all day, a new one tomorrow. */
export const verseOfTheDay = (date = new Date()): Verse => {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000)
  return VERSES[day % VERSES.length]
}
