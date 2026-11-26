import { useMemo } from "react";
import { useMirror } from "../sync/useMirror";
import {
  parseAccounts,
  parseCards,
  parseCategories,
  type AccountRef,
  type CardRef,
  type CategoryRef,
} from "./refs";

export interface Reference {
  accounts: AccountRef[];
  categories: CategoryRef[];
  cards: CardRef[];
  loaded: boolean;
}

/** Accounts, categories and cards from the local mirror (so forms work offline). */
export function useReference(): Reference {
  const accounts = useMirror("accounts");
  const categories = useMirror("categories");
  const cards = useMirror("credit_cards");

  return useMemo(
    () => ({
      accounts: parseAccounts(accounts.records),
      categories: parseCategories(categories.records),
      cards: parseCards(cards.records),
      loaded: accounts.loaded && categories.loaded && cards.loaded,
    }),
    [
      accounts.records,
      accounts.loaded,
      categories.records,
      categories.loaded,
      cards.records,
      cards.loaded,
    ],
  );
}
