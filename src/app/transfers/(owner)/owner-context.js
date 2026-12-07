"use client";

import {createContext, useContext} from "react";

export const Owner = createContext(null);
export const useOwner = () => useContext(Owner);
